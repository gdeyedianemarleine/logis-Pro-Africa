<#
.SYNOPSIS
    Script de build Android (Capacitor + Gradle) pour LOGIS PRO AFRICA V3.0.
.DESCRIPTION
    Verifie la presence reelle de Node.js, du JDK (Java) et du SDK Android
    (ANDROID_HOME / ANDROID_SDK_ROOT). Si les prerequis natifs sont presents,
    synchronise Capacitor et compile les artefacts reels (APK Debug, APK Release,
    AAB Release) puis les copie dans dist/android/.
    Si le JDK ou le SDK Android est absent, affiche un diagnostic clair et quitte
    proprement sans JAMAIS creer de fichier .apk ou .aab factice.
.PARAMETER Mode
    Cible de build : debug | release | bundle | all (defaut: debug).
.PARAMETER SkipInstall
    Ignore l'execution de npm ci dans mobile/.
.PARAMETER CheckOnly
    Verifie uniquement les prerequis locaux sans lancer la compilation.
#>

[CmdletBinding()]
param(
    [ValidateSet("debug", "release", "bundle", "all")]
    [string]$Mode = "debug",
    [switch]$SkipInstall,
    [switch]$CheckOnly
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot  = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$MobileDir = Join-Path $RepoRoot "mobile"
$AndroidDir = Join-Path $MobileDir "android"
$DistDir   = Join-Path $RepoRoot "dist\android"

function Write-Info([string]$Message) {
    Write-Host "[LOGIS-ANDROID] $Message" -ForegroundColor Cyan
}

function Write-Ok([string]$Message) {
    Write-Host "[OK]            $Message" -ForegroundColor Green
}

function Write-Warn([string]$Message) {
    Write-Host "[AVERTISSEMENT] $Message" -ForegroundColor Yellow
}

function Write-Diag([string]$Message) {
    Write-Host "[MANQUANT]      $Message" -ForegroundColor Red
}

function Resolve-AndroidSdkPath {
    $candidates = @()
    if ($env:ANDROID_HOME) { $candidates += $env:ANDROID_HOME }
    if ($env:ANDROID_SDK_ROOT) { $candidates += $env:ANDROID_SDK_ROOT }
    if ($env:LOCALAPPDATA) { $candidates += (Join-Path $env:LOCALAPPDATA "Android\Sdk") }

    foreach ($path in ($candidates | Select-Object -Unique)) {
        if (-not [string]::IsNullOrWhiteSpace($path) -and (Test-Path -LiteralPath $path -PathType Container)) {
            $hasPlatforms = Test-Path -LiteralPath (Join-Path $path "platforms") -PathType Container
            $hasPlatformTools = Test-Path -LiteralPath (Join-Path $path "platform-tools") -PathType Container
            $hasBuildTools = Test-Path -LiteralPath (Join-Path $path "build-tools") -PathType Container
            if ($hasPlatforms -or $hasPlatformTools -or $hasBuildTools) {
                return $path
            }
        }
    }
    return $null
}

function Get-JavaInfo {
    $javaCmd = $null
    if ($env:JAVA_HOME) {
        $candidate = Join-Path $env:JAVA_HOME "bin\java.exe"
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            $javaCmd = $candidate
        }
    }
    if (-not $javaCmd) {
        $cmd = Get-Command java -ErrorAction SilentlyContinue
        if ($cmd) { $javaCmd = $cmd.Source }
    }
    if (-not $javaCmd) { return $null }

    $prevEap = $ErrorActionPreference
    try {
        $ErrorActionPreference = "Continue"
        $rawOut = & $javaCmd -version 2>&1
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
    $first = $rawOut | Select-Object -First 1
    $versionLine = if ($first) { $first.ToString().Trim() } else { "version inconnue" }
    return [PSCustomObject]@{
        Path    = $javaCmd
        Version = $versionLine
    }
}

Write-Info "Verification de l'environnement Android pour LOGIS PRO AFRICA V3.0 (mode: $Mode)"

if (-not (Test-Path -LiteralPath (Join-Path $MobileDir "package.json") -PathType Leaf)) {
    Write-Diag "mobile/package.json introuvable dans $MobileDir"
    exit 1
}

$missing = @()

# 1. Node.js & npm
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
$npmCmd  = Get-Command npm -ErrorAction SilentlyContinue
if ($nodeCmd -and $npmCmd) {
    $nodeVer = (& node -v).Trim()
    Write-Ok "Node.js detecte : $nodeVer ($($nodeCmd.Source))"
} else {
    Write-Diag "Node.js / npm introuvable dans le PATH."
    $missing += "Node.js >= 20 et npm"
}

# 2. Java / JDK
$javaInfo = Get-JavaInfo
if ($javaInfo) {
    Write-Ok "Java detecte : $($javaInfo.Version) ($($javaInfo.Path))"
    if ($javaInfo.Version -notmatch '"(21|22|23)\.' -or -not (Test-Path (Join-Path (Split-Path $javaInfo.Path) 'javac.exe'))) {
        $missing += "JDK 21 complet"
    }
} else {
    Write-Diag "Java / JDK introuvable (definissez JAVA_HOME ou ajoutez JDK 21 au PATH)."
    $missing += "JDK 21 (JAVA_HOME)"
}

# 3. Android SDK
$sdkPath = Resolve-AndroidSdkPath
if ($sdkPath) {
    $env:ANDROID_HOME = $sdkPath
    $env:ANDROID_SDK_ROOT = $sdkPath
    Write-Ok "Android SDK detecte : $sdkPath"
    if (-not (Test-Path (Join-Path $sdkPath 'platforms/android-35/android.jar'))) { $missing += "platforms;android-35" }
    if (-not (Test-Path (Join-Path $sdkPath 'build-tools/35.0.0/aapt2.exe'))) { $missing += "build-tools;35.0.0" }
} else {
    Write-Diag "Android SDK introuvable (ANDROID_HOME / ANDROID_SDK_ROOT non defini ou SDK incomplet)."
    $missing += "Android SDK (ANDROID_HOME / ANDROID_SDK_ROOT)"
}

if ($missing.Count -gt 0) {
    Write-Host ""
    Write-Host "========================================================================" -ForegroundColor Yellow
    Write-Host " BUILD ANDROID IMPOSSIBLE SUR CETTE MACHINE (PREREQUIS MANQUANTS)" -ForegroundColor Yellow
    Write-Host "========================================================================" -ForegroundColor Yellow
    Write-Host " Elements manquants :"
    foreach ($item in $missing) {
        Write-Host "  - $item"
    }
    Write-Host ""
    Write-Host " Actions recommandees :"
    Write-Host "  1. Installez JDK 21 (ex. Eclipse Temurin 21) et definissez JAVA_HOME."
    Write-Host "  2. Installez Android Studio / Android SDK Command-Line Tools et definissez ANDROID_HOME."
    Write-Host "  3. Consultez mobile/README_ANDROID.md pour la procedure complete."
    Write-Host ""
    Write-Host " Aucun fichier .apk ou .aab factice n'a ete cree." -ForegroundColor Cyan
    Write-Host "========================================================================" -ForegroundColor Yellow
    exit 2
}

if ($Mode -ne 'debug' -and ((Test-Path (Join-Path $AndroidDir 'keystore.properties')) -or
    $env:ANDROID_KEYSTORE_PATH -or $env:ANDROID_KEY_ALIAS -or $env:ANDROID_KEYSTORE_PASS -or
    $env:ANDROID_KEY_PASS -or $env:ANDROID_KEYSTORE_BASE64)) {
    & $javaInfo.Path (Join-Path $PSScriptRoot 'build_verify_android_key.java') $RepoRoot
    if ($LASTEXITCODE -ne 0) { throw 'Signature Android invalide.' }
}

if ($CheckOnly) {
    Write-Ok "Tous les prerequis Android sont presents (mode -CheckOnly)."
    exit 0
}

# 4. Installation des dependances Capacitor & synchronisation
Push-Location $MobileDir
try {
    if (-not $SkipInstall) {
        Write-Info "Installation des dependances Capacitor dans mobile/..."
        & npm ci
        if ($LASTEXITCODE -ne 0) { throw "npm ci a echoue (code $LASTEXITCODE)." }
    }

    if (-not (Test-Path (Join-Path $AndroidDir 'app/src/main/java/com/logisproafrica/app/LogisUpdatePlugin.java'))) {
        throw 'Projet Android incomplet. Restaurez mobile/android depuis le depot.'
    }

    Write-Info "Synchronisation des ressources web et plugins (npx cap sync android)..."
    & npx cap sync android
    if ($LASTEXITCODE -ne 0) { throw "npx cap sync android a echoue (code $LASTEXITCODE)." }
    & node prepare-android.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Compilation WebView Android impossible.' }
    & node ../scripts/mobile-config.mjs android
    if ($LASTEXITCODE -ne 0) { throw "Configuration mobile invalide." }
}
finally {
    Pop-Location
}

function Test-LogisAndroidAssets {
    & $javaInfo.Path (Join-Path $PSScriptRoot 'build_verify_android_assets.java') (Join-Path $RepoRoot 'mobile/node_modules/.logis-web') (Join-Path $AndroidDir 'app/src/main/assets/public') @args
    if ($LASTEXITCODE -ne 0) { throw 'Ressources mobiles absentes ou obsoletes.' }
}
Test-LogisAndroidAssets

# 5. Compilation Gradle
$gradleWrapper = Join-Path $AndroidDir "gradlew.bat"
if (-not (Test-Path -LiteralPath $gradleWrapper -PathType Leaf)) {
    Write-Diag "Wrapper Gradle introuvable : $gradleWrapper"
    exit 1
}

$gradleTasks = switch ($Mode) {
    "debug"   { @("assembleDebug") }
    "release" { @("-PdirectApk", "assembleRelease") }
    "bundle"  { @("bundleRelease") }
    "all"     { @("-PdirectApk", "assembleDebug", "assembleRelease") }
}

Push-Location $AndroidDir
try {
    Write-Info "Execution Gradle : $($gradleTasks -join ' ')"
    & $gradleWrapper @gradleTasks
    if ($LASTEXITCODE -ne 0) {
        throw "La compilation Gradle a echoue (code $LASTEXITCODE)."
    }
    if ($Mode -eq "all") {
        & $gradleWrapper bundleRelease
        if ($LASTEXITCODE -ne 0) { throw "La compilation AAB a echoue (code $LASTEXITCODE)." }
    }
}
finally {
    Pop-Location
}

# 6. Copie des artefacts reels vers dist/android/
$outputsToCopy = @(
    @{
        Source = Join-Path $AndroidDir "app\build\outputs\apk\debug\app-debug.apk"
        Dest   = Join-Path $DistDir "logis-pro-africa-debug.apk"
        Modes  = @("debug", "all")
    },
    @{
        Source = Join-Path $AndroidDir "app\build\outputs\apk\release\app-release.apk"
        Dest   = Join-Path $DistDir "logis-pro-africa-release.apk"
        Modes  = @("release", "all")
    },
    @{
        Source = Join-Path $AndroidDir "app\build\outputs\apk\release\app-release-unsigned.apk"
        Dest   = Join-Path $DistDir "logis-pro-africa-release-unsigned.apk"
        Modes  = @("release", "all")
    },
    @{
        Source = Join-Path $AndroidDir "app\build\outputs\bundle\release\app-release.aab"
        Dest   = Join-Path $DistDir "logis-pro-africa-release.aab"
        Modes  = @("bundle", "all")
    }
)

$copiedCount = 0
foreach ($item in $outputsToCopy) {
    if (($item.Modes -contains $Mode) -and (Test-Path -LiteralPath $item.Source -PathType Leaf)) {
        if (-not (Test-Path -LiteralPath $DistDir -PathType Container)) {
            New-Item -ItemType Directory -Path $DistDir -Force | Out-Null
        }
        Test-LogisAndroidAssets $item.Source
        Copy-Item -LiteralPath $item.Source -Destination $item.Dest -Force
        $hash = (Get-FileHash -LiteralPath $item.Dest -Algorithm SHA256).Hash
        $sizeKB = [Math]::Round((Get-Item -LiteralPath $item.Dest).Length / 1KB, 1)
        Write-Ok "Artefact copie : $($item.Dest) ($sizeKB Ko, SHA256: $hash)"
        $copiedCount++
    }
}

$expected = if ($Mode -eq 'all') { 3 } else { 1 }
if ($copiedCount -ne $expected) {
    Write-Diag "Nombre de paquets inattendu apres Gradle : $copiedCount sur $expected."
    exit 1
}

Write-Ok "Build Android termine avec succes ($copiedCount artefact(s) dans $DistDir)."
exit 0
