#Requires -Version 7.0
# Contrôle de l'installateur sur un compte Windows jetable et vierge.
[CmdletBinding()]
param(
    [string]$SetupPath = (Join-Path $PSScriptRoot '..\dist\windows\LogisProAfrica_Setup.exe'),
    [ValidatePattern('^[a-fA-F0-9]{64}$')][string]$ExpectedSHA256
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if (-not $IsWindows -or -not [Environment]::Is64BitOperatingSystem) { throw 'Windows 64 bits requis.' }
$setup = (Resolve-Path -LiteralPath $SetupPath).Path
$hash = (Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash
if ($ExpectedSHA256 -and $ExpectedSHA256 -ne $hash) { throw 'Empreinte de l''installateur incorrecte.' }
Write-Host "Installeur testé (SHA256) $hash"
$userRoot = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'LogisProAfrica'
if (Test-Path -LiteralPath $userRoot) { throw 'Profil déjà utilisé. Choisir un compte Windows vierge.' }
foreach ($hive in 'HKLM:', 'HKCU:') {
    foreach ($view in 'SOFTWARE', 'SOFTWARE\WOW6432Node') {
        $key = "$hive\$view\Microsoft\Windows\CurrentVersion\Uninstall\{8F4B2C1D-3E7A-4A92-9B5C-6D1E0F4A3000}_is1"
        if (Test-Path -LiteralPath $key) { throw 'Installation existante détectée. Exécution refusée.' }
    }
}
$stage = Join-Path ([IO.Path]::GetTempPath()) ('logis-ci-' + [guid]::NewGuid().ToString('N'))
$program = Join-Path $stage 'Programme de test'
$null = New-Item -ItemType Directory -Path $stage
function Invoke-CheckedProgram([string]$File, [string[]]$Arguments, [int]$MaxSeconds) {
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = $File
    $info.WorkingDirectory = Split-Path -Parent $File
    $info.UseShellExecute = $false
    foreach ($argument in $Arguments) { $info.ArgumentList.Add($argument) }
    $process = [Diagnostics.Process]::Start($info)
    try {
        if (-not $process.WaitForExit($MaxSeconds * 1000)) {
            $process.Kill($true)
            throw "Délai dépassé pour $File"
        }
        if ($process.ExitCode -ne 0) { throw "$File a quitté avec le code $($process.ExitCode)." }
    } finally { $process.Dispose() }
}
function Assert-NonEmpty([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf) -or (Get-Item -LiteralPath $Path).Length -eq 0) {
        throw "Fichier absent ou vide dans l'installation : $Path"
    }
}
$silent = @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-')
$installArgs = $silent + @('/TYPE=standard','/NOICONS','/MERGETASKS=!desktopicon,!startmenuicon,!autostart,!freellmapi_autostart',"/DIR=$program","/LOG=$stage\setup.log")
Write-Host "Dossier de recette $stage"
Invoke-CheckedProgram $setup $installArgs 240
$uninstall = Join-Path $program 'unins000.exe'
Assert-NonEmpty $uninstall
try {
    foreach ($file in 'LogisProAfrica.exe','LogisProAfrica.cmd','runtime\node.exe','desktop\launcher.mjs','server.mjs','public\index.html') {
        Assert-NonEmpty (Join-Path $program $file)
    }
    $modeFile = Join-Path $userRoot 'config\install-mode.json'
    Assert-NonEmpty $modeFile
    $mode = Get-Content -LiteralPath $modeFile -Raw | ConvertFrom-Json
    if ($mode.installMode -ne 'standard' -or $mode.programDir -ne $program) { throw 'Mode ou emplacement inattendu.' }
    $runtime = Join-Path $program 'runtime\node.exe'
    $audit = Join-Path $PSScriptRoot 'build_verify_assets.mjs'
    Invoke-CheckedProgram $runtime @($audit, (Join-Path $program 'public')) 60
    $env:NODE_ENV = 'test'
    $db = Join-Path $userRoot 'data\agency.sqlite'
    $desktopLog = Join-Path $userRoot 'logs\desktop.log'
    $launcher = Join-Path $program 'LogisProAfrica.exe'
    for ($i=1; $i -le 2; $i++) {
        Invoke-CheckedProgram $launcher @('--headless','--data-dir',$userRoot,'--exit-after','1500') 90
        Assert-NonEmpty $db
        Assert-NonEmpty $desktopLog
        $log = Get-Content -LiteralPath $desktopLog -Raw
        if ([regex]::Matches($log, 'status=healthy').Count -ne $i) { throw 'Échec du contrôle de santé local.' }
        if (Test-Path -LiteralPath (Join-Path $userRoot 'app.lock')) { throw 'Verrou non libéré.' }
    }
    $dbHash = (Get-FileHash -LiteralPath $db -Algorithm SHA256).Hash
    Write-Host 'Installation, démarrage local et réouverture de la base SQLite réussis.'
} finally {
    Invoke-CheckedProgram $uninstall ($silent + @("/LOG=$stage\uninstall.log")) 180
}
for ($i = 0; $i -lt 30 -and (Test-Path -LiteralPath $uninstall); $i++) { Start-Sleep -Seconds 1 }
foreach ($name in 'LogisProAfrica.exe','LogisProAfrica.cmd','runtime\node.exe','server.mjs','unins000.exe') {
    if (Test-Path -LiteralPath (Join-Path $program $name)) { throw "Fichier programme restant après désinstallation : $name" }
}
if ((Get-FileHash -LiteralPath $db -Algorithm SHA256).Hash -ne $dbHash) { throw 'La base a changé pendant la désinstallation.' }
Assert-NonEmpty $modeFile
Write-Host 'Désinstallation silencieuse réussie et données utilisateur inchangées.'
