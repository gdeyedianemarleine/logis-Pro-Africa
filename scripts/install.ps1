<#
.SYNOPSIS
    Installs and verifies LOGIS PRO AFRICA V3.0 on Windows.
.DESCRIPTION
    Checks Node.js >= 24, creates application data/backups/logs directories in
    %LOCALAPPDATA%\LogisProAfrica, installs npm dependencies, automatically installs
    freeLLMAPI for local AI functionality, and runs verification tests.
.PARAMETER Silent
    Suppresses interactive prompts and runs non-interactively.
.PARAMETER DryRun
    Displays planned actions without modifying the filesystem or installing packages.
.PARAMETER Mode
    Installation mode: 'prod' (default) or 'dev'.
.PARAMETER DataRoot
    Override for the user data root directory (default: %LOCALAPPDATA%\LogisProAfrica).
.PARAMETER SkipTests
    Skip running the verification test suite after installation.
.PARAMETER SkipFreellmapi
    Skip automatic freeLLMAPI installation (for advanced use cases only).
.PARAMETER FreellmapiModel
    LLM model to pre-download for freeLLMAPI (default: 'llava:latest', options: 'phi:2.7b', 'llama3:8b', 'mistral:7b', 'qwen2:7b', 'llava:latest').
#>
[CmdletBinding()]
param(
    [switch]$Silent,
    [switch]$DryRun,
    [ValidateSet('dev', 'prod')]
    [string]$Mode = 'prod',
    [string]$DataRoot = (Join-Path $env:LOCALAPPDATA 'LogisProAfrica'),
    [switch]$SkipTests,
    [switch]$SkipFreellmapi,
    [ValidateSet('phi:2.7b', 'llama3:8b', 'mistral:7b', 'qwen2:7b', 'llava:latest')]
    [string]$FreellmapiModel = 'llava:latest'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir

function Write-Info([string]$Message) {
    if (-not $Silent) {
        Write-Host "[INFO] $Message" -ForegroundColor Cyan
    }
}

function Write-Ok([string]$Message) {
    if (-not $Silent) {
        Write-Host "[OK]   $Message" -ForegroundColor Green
    }
}

function Write-Warn([string]$Message) {
    Write-Host "[WARN] $Message" -ForegroundColor Yellow
}

function Write-Fail([string]$Message) {
    Write-Host "[ERR]  $Message" -ForegroundColor Red
}

function Test-NodeVersion {
    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    if (-not $nodeCmd) {
        throw "Node.js introuvable dans le PATH. Installez Node.js >= 24 avant de continuer."
    }

    $rawVersion = (& node -v).Trim()
    if ($rawVersion -notmatch '^v?(\d+)\.(\d+)\.(\d+)') {
        throw "Impossible d'analyser la version de Node.js: $rawVersion"
    }

    $major = [int]$Matches[1]
    if ($major -lt 24) {
        throw "Node.js >= 24 est requis (version detectee: $rawVersion)."
    }

    Write-Ok "Node.js detecte: $rawVersion"

    $npmCmd = Get-Command npm -ErrorAction SilentlyContinue
    if (-not $npmCmd) {
        throw "npm introuvable dans le PATH."
    }
    $npmVersion = (& npm -v).Trim()
    Write-Ok "npm detecte: v$npmVersion"
}

function Ensure-Directories {
    $dirs = @(
        $DataRoot,
        (Join-Path $DataRoot 'data'),
        (Join-Path $DataRoot 'backups'),
        (Join-Path $DataRoot 'logs')
    )

    foreach ($dir in $dirs) {
        if (Test-Path -LiteralPath $dir) {
            Write-Info "Repertoire deja present: $dir"
        } elseif ($DryRun) {
            Write-Info "[DryRun] Creation du repertoire: $dir"
        } else {
            New-Item -ItemType Directory -Path $dir -Force | Out-Null
            Write-Ok "Repertoire cree: $dir"
        }
    }
}

function Install-Dependencies {
    $lockFile = Join-Path $ProjectRoot 'package-lock.json'
    $pkgFile = Join-Path $ProjectRoot 'package.json'
    if (-not (Test-Path -LiteralPath $pkgFile)) {
        throw "package.json introuvable dans $ProjectRoot"
    }

    $npmArgs = @()
    if (Test-Path -LiteralPath $lockFile) {
        $npmArgs += 'ci'
    } else {
        $npmArgs += 'install'
    }

    if ($Mode -eq 'prod') {
        $npmArgs += '--omit=dev'
    }
    if ($Silent) {
        $npmArgs += '--no-audit'
        $npmArgs += '--no-fund'
    }

    if ($DryRun) {
        Write-Info "[DryRun] Execution: npm $($npmArgs -join ' ') (dans $ProjectRoot)"
        return
    }

    Write-Info "Installation des dependances (mode: $Mode): npm $($npmArgs -join ' ')"
    Push-Location $ProjectRoot
    try {
        & npm @npmArgs
        if ($LASTEXITCODE -ne 0) {
            throw "Echec de l'installation des dependances npm (code $LASTEXITCODE)."
        }
        Write-Ok "Dependances installees avec succes."
    } finally {
        Pop-Location
    }
}

function Invoke-FreellmapiInstallation {
    if ($DryRun) {
        Write-Info "[DryRun] Installation freeLLMAPI (mode: $FreellmapiModel)"
        return
    }

    $FreellmapiScript = Join-Path $ScriptDir 'install-freellmapi.ps1'
    if (-not (Test-Path -LiteralPath $FreellmapiScript)) {
        Write-Warn "Script install-freellmapi.ps1 introuvable à $FreellmapiScript"
        Write-Warn "L'installation de freeLLMAPI sera ignorée."
        return
    }

    Write-Info "Installation de freeLLMAPI (mode: $FreellmapiModel)..."
    & powershell.exe -ExecutionPolicy Bypass -File $FreellmapiScript -Silent -AutoStart -Model $FreellmapiModel -Port 9090
    if ($LASTEXITCODE -ne 0) {
        Write-Warn "L'installation de freeLLMAPI a échoué (code $LASTEXITCODE)."
        Write-Warn "L'IA locale ne sera pas disponible."
    } else {
        Write-Ok "freeLLMAPI installé avec succès sur le port 9090."
    }

    Write-Info "Configuration de l'environnement pour l'IA locale..."
    $userEnvPath = Join-Path $DataRoot '.env'
    & powershell.exe -ExecutionPolicy Bypass -File "$ScriptDir\configure.ps1" -EnableLocalAI -FreellmapiPort 9090 -Force -EnvPath $userEnvPath
    if ($LASTEXITCODE -ne 0) {
        Write-Warn "La configuration de l'environnement a échoué (code $LASTEXITCODE)."
        Write-Warn "L'IA locale peut ne pas fonctionner correctement."
    } else {
        Write-Ok "Environnement configuré pour l'IA locale."
    }
}

function Invoke-VerificationTests {
    if ($SkipTests) {
        Write-Warn "Tests de verification ignores (-SkipTests)."
        return
    }

    if ($DryRun) {
        Write-Info "[DryRun] Execution: npm test (dans $ProjectRoot)"
        return
    }

    Write-Info "Execution des tests de verification (npm test)..."
    Push-Location $ProjectRoot
    try {
        & npm test
        if ($LASTEXITCODE -ne 0) {
            throw "Les tests de verification ont echoue (code $LASTEXITCODE)."
        }
        Write-Ok "Tous les tests de verification ont reussi."
    } finally {
        Pop-Location
    }
}

try {
    Write-Info "=== Installation LOGIS PRO AFRICA V3.0 (Mode: $Mode) ==="
    if ($DryRun) {
        Write-Warn "Mode DryRun actif: aucune modification ne sera appliquee."
    }

    Test-NodeVersion
    Ensure-Directories
    Install-Dependencies

    if (-not $SkipFreellmapi) {
        Invoke-FreellmapiInstallation
    }

    Invoke-VerificationTests

    Write-Ok "Installation terminee avec succes."
    if (-not $Silent) {
        Write-Host "Prochaines etapes:" -ForegroundColor Cyan
        if (-not $SkipFreellmapi) {
            Write-Host "  1. Demarrer le serveur        : .\scripts\start.ps1"
            Write-Host "  2. Verifier freeLLMAPI         : http://127.0.0.1:9090"
            Write-Host "  3. Executer le diagnostic     : .\scripts\diagnostics.ps1"
        } else {
            Write-Host "  1. Configurer l'environnement : .\scripts\configure.ps1"
            Write-Host "  2. Demarrer le serveur        : .\scripts\start.ps1"
            Write-Host "  3. Executer le diagnostic     : .\scripts\diagnostics.ps1"
        }
    }
    exit 0
} catch {
    Write-Fail $_.Exception.Message
    exit 1
}
