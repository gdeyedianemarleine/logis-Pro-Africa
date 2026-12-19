[CmdletBinding()]
param(
    [switch]$BuildBundleIfMissing
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$RepoRoot  = Split-Path -Parent $PSScriptRoot
$IssPath   = Join-Path $RepoRoot 'packaging\windows\setup.iss'
$BundleDir = Join-Path $RepoRoot 'dist\windows\LogisProAfrica'
$OutExe    = Join-Path $RepoRoot 'dist\windows\LogisProAfrica_Setup.exe'

Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  LOGIS PRO AFRICA V3.0 — Compilation Installateur Inno Setup' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan

if (-not (Test-Path $IssPath)) {
    throw "Script Inno Setup introuvable : $IssPath"
}

# 1. Locate ISCC.exe (Inno Setup 6 Compiler)
$IsccPath = $null
$IsccCmd = Get-Command ISCC.exe -ErrorAction SilentlyContinue
if ($IsccCmd) {
    $IsccPath = $IsccCmd.Source
} else {
    $Candidates = @(@(
        (Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'),
        (Join-Path $env:ProgramFiles 'Inno Setup 6\ISCC.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 6\ISCC.exe')
    ) | Where-Object { $_ -and (Test-Path $_) })
    if ($Candidates.Count -gt 0) {
        $IsccPath = $Candidates[0]
    }
}

if (-not $IsccPath) {
    Write-Host ''
    Write-Host '[ERREUR] Inno Setup 6 (ISCC.exe) est introuvable sur cette machine.' -ForegroundColor Red
    Write-Host ''
    Write-Host 'Options pour générer LogisProAfrica_Setup.exe :' -ForegroundColor Yellow
    Write-Host '  1. Installer Inno Setup 6 localement via winget :'
    Write-Host '       winget install --id JRSoftware.InnoSetup -e'
    Write-Host '     ou depuis : https://jrsoftware.org/isinfo.php'
    Write-Host '  2. Ou lancer le workflow GitHub Actions Windows Release'
    Write-Host '     (qui installe Inno Setup 6 automatiquement sur windows-latest).'
    Write-Host ''
    exit 1
}

Write-Host "[OK] ISCC.exe détecté : $IsccPath" -ForegroundColor Green

# 2. Ensure portable bundle exists before compiling installer
if (-not (Test-Path $BundleDir)) {
    if ($BuildBundleIfMissing) {
        Write-Host '[INFO] Bundle portable absent — lancement de build_windows.ps1...'
        & (Join-Path $PSScriptRoot 'build_windows.ps1') -TrySEA
    } else {
        throw "Le dossier bundle $BundleDir est introuvable. Exécutez d'abord scripts\build_windows.ps1 (ou passez -BuildBundleIfMissing)."
    }
}

# Le programme de mise à jour installé vérifie cette même empreinte.
$PinFile = Join-Path $BundleDir 'windows-signer.txt'
$ExpectedThumbprint = $null
if (Test-Path -LiteralPath $PinFile) {
    $ExpectedThumbprint = (Get-Content -LiteralPath $PinFile -Raw).Trim()
    $Launcher = Get-AuthenticodeSignature -LiteralPath (Join-Path $BundleDir 'LogisProAfrica.exe')
    if ($ExpectedThumbprint -notmatch '^[A-F0-9]{40}$' -or $Launcher.Status -ne 'Valid' -or
        -not $Launcher.TimeStamperCertificate -or $Launcher.SignerCertificate.Thumbprint -ne $ExpectedThumbprint) {
        throw 'Signature du lanceur Windows absente ou incohérente.'
    }
} elseif ($env:WINDOWS_PFX_BASE64 -or $env:WINDOWS_PFX_PASSWORD) {
    throw "Le lanceur doit être signé avant la compilation de l’installateur. Relancez build_windows.ps1 -TrySEA."
}

# 3. Compile setup.iss
Write-Host "[INFO] Compilation de $IssPath ..."
$Version = (Get-Content (Join-Path $BundleDir 'package.json') -Raw | ConvertFrom-Json).version
if ($Version -notmatch '^\d+\.\d+\.\d+([+-][0-9A-Za-z.-]+)?$') { throw 'Version invalide.' }
& $IsccPath "/DMyAppVersion=$Version" $IssPath
if ($LASTEXITCODE -ne 0) {
    throw "La compilation Inno Setup a échoué (code $LASTEXITCODE)."
}

if (-not (Test-Path $OutExe)) {
    throw "Installateur attendu introuvable après compilation : $OutExe"
}

& (Join-Path $PSScriptRoot 'sign_windows.ps1') -Path $OutExe -ExpectedThumbprint $ExpectedThumbprint
$Hash = (Get-FileHash -Path $OutExe -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -Path "$OutExe.sha256" -Value "$Hash  $(Split-Path -Leaf $OutExe)" -Encoding ASCII

Write-Host "[OK] Installateur généré : $OutExe" -ForegroundColor Green
Write-Host "[OK] SHA-256             : $Hash" -ForegroundColor Green
