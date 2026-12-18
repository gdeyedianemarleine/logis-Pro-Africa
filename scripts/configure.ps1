<#
.SYNOPSIS
    Configures LOGIS PRO AFRICA V3.0 environment (.env and config.json) without echoing secrets.
.DESCRIPTION
    Supports interactive secret-safe configuration or loading values from a JSON/.env file
    via -ConfigFile. Automatically generates cryptographic MFA_KEY and VAULT_KEY when omitted.
    Optionally configures freeLLMAPI for local AI functionality.
.PARAMETER ConfigFile
    Optional path to a JSON or .env file supplying configuration key/value pairs.
.PARAMETER Mode
    Target runtime mode: 'prod' (default) or 'dev'.
.PARAMETER EnvPath
    Output path for the .env file (default: <ProjectRoot>\.env).
.PARAMETER ConfigJsonPath
    Output path for non-secret runtime metadata config.json
    (default: %LOCALAPPDATA%\LogisProAfrica\config.json).
.PARAMETER DataRoot
    User data root directory (default: %LOCALAPPDATA%\LogisProAfrica).
.PARAMETER Force
    Overwrite existing .env and config.json without prompting.
.PARAMETER EnableLocalAI
    Enable local AI mode using freeLLMAPI (default: true if freeLLMAPI is detected).
.PARAMETER FreellmapiPort
    Port where freeLLMAPI is running (default: 9090).
#>
[CmdletBinding()]
param(
    [string]$ConfigFile,
    [ValidateSet('dev', 'prod')]
    [string]$Mode = 'prod',
    [string]$EnvPath,
    [string]$ConfigJsonPath,
    [string]$DataRoot = (Join-Path $env:LOCALAPPDATA 'LogisProAfrica'),
    [switch]$Force,
    [switch]$EnableLocalAI,
    [int]$FreellmapiPort = 9090,
    [string]$AdminLogin,
    [string]$AdminPassword,
    [string]$AdminCode,
    [string]$MfaKey,
    [string]$VaultKey
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
if (-not $EnvPath) { $EnvPath = Join-Path $ProjectRoot '.env' }
if (-not $ConfigJsonPath) { $ConfigJsonPath = Join-Path $DataRoot 'config.json' }

$SecretKeys = @('ADMIN_PASSWORD', 'ADMIN_CODE', 'MFA_KEY', 'VAULT_KEY', 'PAYSTACK_SECRET_KEY')

# Check if any secret parameters were provided
$hasProvidedSecrets = $AdminPassword -or $AdminCode -or $MfaKey -or $VaultKey

function Write-Warn([string]$Message) {
    Write-Host "[WARN] $Message" -ForegroundColor Yellow
}

function New-HexSecret([int]$ByteCount = 32) {
    $bytes = New-Object byte[] $ByteCount
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $rng.GetBytes($bytes)
    } finally {
        $rng.Dispose()
    }
    return ([System.BitConverter]::ToString($bytes) -replace '-', '').ToLowerInvariant()
}

function ConvertFrom-SecureStringPlain([System.Security.SecureString]$Secure) {
    if ($null -eq $Secure) { return '' }
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
    try {
        return [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    } finally {
        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }
}

function Read-ConfigFile([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) {
        throw "Fichier de configuration introuvable: $Path"
    }
    $ext = [System.IO.Path]::GetExtension($Path).ToLowerInvariant()
    $map = @{}
    if ($ext -eq '.json') {
        $obj = Get-Content -LiteralPath $Path -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($prop in $obj.PSObject.Properties) {
            if ($null -ne $prop.Value) {
                $map[$prop.Name] = [string]$prop.Value
            }
        }
    } else {
        foreach ($line in (Get-Content -LiteralPath $Path -Encoding UTF8)) {
            $trimmed = $line.Trim()
            if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
            $idx = $trimmed.IndexOf('=')
            if ($idx -lt 1) { continue }
            $k = $trimmed.Substring(0, $idx).Trim()
            $v = $trimmed.Substring($idx + 1).Trim()
            if (($v.StartsWith('"') -and $v.EndsWith('"')) -or ($v.StartsWith("'") -and $v.EndsWith("'"))) {
                $v = $v.Substring(1, $v.Length - 2)
            }
            $map[$k] = $v
        }
    }
    return $map
}

function Format-EnvValue([string]$Value) {
    if ($Value -match '[\s#"'']') {
        $escaped = $Value.Replace('\', '\\').Replace('"', '\"')
        return "`"$escaped`""
    }
    return $Value
}

function Restrict-FileAcl([string]$Path) {
    try {
        $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
        & icacls $Path /inheritance:r /grant:r "${user}:(R,W)" | Out-Null
    } catch {
        Write-Host "[WARN] Impossible de restreindre les ACL sur $Path : $($_.Exception.Message)" -ForegroundColor Yellow
    }
}

try {
    if ((Test-Path -LiteralPath $EnvPath) -and -not $Force -and -not $ConfigFile) {
        $confirm = Read-Host "Le fichier $EnvPath existe deja. Ecraser ? (o/N)"
        if ($confirm -notin @('o', 'O', 'y', 'Y', 'oui', 'yes')) {
            Write-Host "[INFO] Configuration annulee." -ForegroundColor Yellow
            exit 0
        }
    }

    $cfg = @{}
    if ($ConfigFile) {
        Write-Host "[INFO] Chargement de la configuration depuis $ConfigFile..." -ForegroundColor Cyan
        $cfg = Read-ConfigFile -Path $ConfigFile
    }

    $defaultNodeEnv = if ($Mode -eq 'prod') { 'production' } else { 'development' }
    $defaultHost = '127.0.0.1'
    $defaultPort = '5173'
    $defaultDb = Join-Path (Join-Path $DataRoot 'data') $(if ($Mode -eq 'prod') { 'agency.sqlite' } else { 'data.sqlite' })

    # Determine if we should run in interactive mode
    # Interactive mode: no -Force and no secret parameters provided
    $shouldBeInteractive = (-not $Force) -and (-not $hasProvidedSecrets) -and (-not $ConfigFile)

    # Set default values only if absent from loaded ConfigFile
    if (-not $cfg.ContainsKey('HOST') -or -not $cfg['HOST']) { $cfg['HOST'] = $defaultHost }
    if (-not $cfg.ContainsKey('PORT') -or -not $cfg['PORT']) { $cfg['PORT'] = $defaultPort }
    if (-not $cfg.ContainsKey('DB_PATH') -or -not $cfg['DB_PATH']) { $cfg['DB_PATH'] = $defaultDb }
    if (-not $cfg.ContainsKey('ADMIN_LOGIN') -or -not $cfg['ADMIN_LOGIN']) { $cfg['ADMIN_LOGIN'] = 'admin@logispro.africa' }

    if ($hasProvidedSecrets -or $Force) {
        # Non-interactive mode: use provided parameters or generate defaults
        Write-Host "[INFO] Configuration non-interactive" -ForegroundColor Cyan
        if ($AdminLogin) { $cfg['ADMIN_LOGIN'] = $AdminLogin }
        if ($AdminPassword) { $cfg['ADMIN_PASSWORD'] = $AdminPassword }
        if ($AdminCode) { $cfg['ADMIN_CODE'] = $AdminCode }
        if ($MfaKey) {
            if ($MfaKey.Length -lt 64) {
                Write-Warn "MFA_KEY doit contenir au moins 64 caracteres hexadecimaux."
            }
            $cfg['MFA_KEY'] = $MfaKey
        }
        if ($VaultKey) {
            if ($VaultKey.Length -lt 64) {
                Write-Warn "VAULT_KEY doit contenir au moins 64 caracteres hexadecimaux."
            }
            $cfg['VAULT_KEY'] = $VaultKey
        }
    } elseif ($shouldBeInteractive) {
        Write-Host "=== Configuration interactive LOGIS PRO AFRICA V3.0 ===" -ForegroundColor Cyan

        $inHost = Read-Host "Adresse d'ecoute HOST [$defaultHost]"
        if ($inHost) { $cfg['HOST'] = $inHost.Trim() }

        $inPort = Read-Host "Port d'ecoute PORT [$defaultPort]"
        if ($inPort) { $cfg['PORT'] = $inPort.Trim() }

        $inDb = Read-Host "Chemin base SQLite DB_PATH [$defaultDb]"
        if ($inDb) { $cfg['DB_PATH'] = $inDb.Trim() }

        $inAdminLogin = Read-Host "Identifiant administrateur ADMIN_LOGIN [admin@logispro.africa]"
        if ($inAdminLogin) { $cfg['ADMIN_LOGIN'] = $inAdminLogin.Trim() }

        $secPass = Read-Host "Mot de passe administrateur ADMIN_PASSWORD (min 12 caracteres, masque)" -AsSecureString
        $plainPass = ConvertFrom-SecureStringPlain $secPass
        if ($plainPass.Length -gt 0 -and $plainPass.Length -lt 12) {
            throw "ADMIN_PASSWORD doit contenir au moins 12 caracteres."
        }
        if ($plainPass) { $cfg['ADMIN_PASSWORD'] = $plainPass }

        $secCode = Read-Host "Code de recuperation ADMIN_CODE (min 8 caracteres, masque, Entree pour generer)" -AsSecureString
        $plainCode = ConvertFrom-SecureStringPlain $secCode
        if (-not $plainCode) {
            $plainCode = "LOGIS-" + (New-HexSecret -ByteCount 8).ToUpperInvariant()
            Write-Host "[INFO] ADMIN_CODE genere automatiquement (stocke dans .env, non affiche)." -ForegroundColor Cyan
        } elseif ($plainCode.Length -lt 8) {
            throw "ADMIN_CODE doit contenir au moins 8 caracteres."
        }
        $cfg['ADMIN_CODE'] = $plainCode

        $secPaystack = Read-Host "Cle secrete Paystack PAYSTACK_SECRET_KEY (optionnel, masque)" -AsSecureString
        $plainPaystack = ConvertFrom-SecureStringPlain $secPaystack
        if ($plainPaystack) { $cfg['PAYSTACK_SECRET_KEY'] = $plainPaystack }
    }

    if (-not $cfg.ContainsKey('NODE_ENV') -or -not $cfg['NODE_ENV']) { $cfg['NODE_ENV'] = $defaultNodeEnv }
    if (-not $cfg.ContainsKey('HOST') -or -not $cfg['HOST']) { $cfg['HOST'] = $defaultHost }
    if (-not $cfg.ContainsKey('PORT') -or -not $cfg['PORT']) { $cfg['PORT'] = $defaultPort }
    if (-not $cfg.ContainsKey('DB_PATH') -or -not $cfg['DB_PATH']) { $cfg['DB_PATH'] = $defaultDb }
    if (-not $cfg.ContainsKey('MFA_KEY') -or -not $cfg['MFA_KEY']) { $cfg['MFA_KEY'] = New-HexSecret -ByteCount 32 }
    if (-not $cfg.ContainsKey('VAULT_KEY') -or -not $cfg['VAULT_KEY']) { $cfg['VAULT_KEY'] = New-HexSecret -ByteCount 32 }

    $portNum = 0
    if (-not [int]::TryParse([string]$cfg['PORT'], [ref]$portNum) -or $portNum -lt 1 -or $portNum -gt 65535) {
        throw "PORT invalide: $($cfg['PORT'])"
    }

    $dbDir = Split-Path -Parent $cfg['DB_PATH']
    if ($dbDir -and -not (Test-Path -LiteralPath $dbDir)) {
        New-Item -ItemType Directory -Path $dbDir -Force | Out-Null
    }
    $configJsonDir = Split-Path -Parent $ConfigJsonPath
    if ($configJsonDir -and -not (Test-Path -LiteralPath $configJsonDir)) {
        New-Item -ItemType Directory -Path $configJsonDir -Force | Out-Null
    }

    $orderedKeys = @(
        'NODE_ENV', 'HOST', 'PORT', 'DB_PATH',
        'ADMIN_LOGIN', 'ADMIN_PASSWORD', 'ADMIN_CODE',
        'MFA_KEY', 'VAULT_KEY', 'PAYSTACK_SECRET_KEY',
        'LOCAL_AI_ENABLED', 'FREELLMAPI_PORT'
    )
    $extraKeys = @($cfg.Keys | Where-Object { $_ -notin $orderedKeys } | Sort-Object)

    if ($EnableLocalAI) {
        $cfg['LOCAL_AI_ENABLED'] = 'true'
        $cfg['FREELLMAPI_PORT'] = $FreellmapiPort
        Write-Host "[INFO] Mode AI local active - freeLLMAPI sur le port $FreellmapiPort" -ForegroundColor Cyan
    }

    $envLines = @(
        "# LOGIS PRO AFRICA V3.0 - Configuration environnement",
        "# Genere le $(Get-Date -Format 'yyyy-MM-ddTHH:mm:ssK') - NE PAS COMMITER CE FICHIER"
    )
    foreach ($k in ($orderedKeys + $extraKeys)) {
        if ($cfg.ContainsKey($k) -and $null -ne $cfg[$k] -and $cfg[$k] -ne '') {
            $envLines += "$k=$(Format-EnvValue ([string]$cfg[$k]))"
        }
    }

    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllLines($EnvPath, $envLines, $utf8NoBom)
    Restrict-FileAcl -Path $EnvPath

    # Write non-secret runtime metadata to config.json
    $publicConfig = [ordered]@{
        app         = 'LOGIS PRO AFRICA'
        version     = '3.0'
        mode        = $Mode
        nodeEnv     = $cfg['NODE_ENV']
        host        = $cfg['HOST']
        port        = $portNum
        dbPath      = $cfg['DB_PATH']
        dataRoot    = $DataRoot
        envPath     = $EnvPath
        adminLogin  = if ($cfg.ContainsKey('ADMIN_LOGIN')) { $cfg['ADMIN_LOGIN'] } else { '' }
        localAiEnabled = if ($cfg.ContainsKey('LOCAL_AI_ENABLED')) { [bool]::Parse($cfg['LOCAL_AI_ENABLED']) } else { $false }
        freellmapiPort = if ($cfg.ContainsKey('FREELLMAPI_PORT')) { [int]$cfg['FREELLMAPI_PORT'] } else { 9090 }
        configuredAt = (Get-Date).ToUniversalTime().ToString('o')
        secretsConfigured = [ordered]@{
            adminPassword = ($cfg.ContainsKey('ADMIN_PASSWORD') -and $cfg['ADMIN_PASSWORD'].Length -gt 0)
            adminCode     = ($cfg.ContainsKey('ADMIN_CODE') -and $cfg['ADMIN_CODE'].Length -gt 0)
            mfaKey        = ($cfg.ContainsKey('MFA_KEY') -and $cfg['MFA_KEY'].Length -ge 64)
            vaultKey      = ($cfg.ContainsKey('VAULT_KEY') -and $cfg['VAULT_KEY'].Length -ge 64)
            paystack      = ($cfg.ContainsKey('PAYSTACK_SECRET_KEY') -and $cfg['PAYSTACK_SECRET_KEY'].Length -gt 0)
        }
    }
    [System.IO.File]::WriteAllText($ConfigJsonPath, ($publicConfig | ConvertTo-Json -Depth 4), $utf8NoBom)
    Restrict-FileAcl -Path $ConfigJsonPath

    Write-Host "[OK]   Fichier .env ecrit : $EnvPath (secrets masques)" -ForegroundColor Green
    Write-Host "[OK]   Fichier config.json ecrit : $ConfigJsonPath" -ForegroundColor Green
    Write-Host "[INFO] Resume (valeurs non-secretes):" -ForegroundColor Cyan
    Write-Host "       NODE_ENV=$($cfg['NODE_ENV']), HOST=$($cfg['HOST']), PORT=$portNum, DB_PATH=$($cfg['DB_PATH'])"
    foreach ($sk in $SecretKeys) {
        $present = $cfg.ContainsKey($sk) -and $cfg[$sk].Length -gt 0
        Write-Host "       $sk=$(if ($present) { '<configure>' } else { '<non defini>' })"
    }
    exit 0
} catch {
    Write-Host "[ERR]  $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
