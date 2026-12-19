# Release gate. Unsigned CI artefacts are built by the separate Build Windows workflow.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$dist = Join-Path (Split-Path -Parent $PSScriptRoot) 'dist/windows'
$bundle = Join-Path $dist 'LogisProAfrica'
$pin = (Get-Content -LiteralPath (Join-Path $bundle 'windows-signer.txt') -Raw).Trim()
if ($pin -notmatch '^[0-9A-F]{40}$') { throw 'Empreinte Authenticode absente ou invalide.' }
$package = Get-Content -LiteralPath (Join-Path $bundle 'package.json') -Raw | ConvertFrom-Json
if ($package.version -ne $env:VERSION) { throw 'Version Windows incohérente.' }
foreach ($file in @('LogisProAfrica_Setup.exe', 'LogisProAfrica/LogisProAfrica.exe')) {
    $signature = Get-AuthenticodeSignature -LiteralPath (Join-Path $dist $file)
    if ($signature.Status -ne 'Valid' -or -not $signature.TimeStamperCertificate -or
        $signature.SignerCertificate.Thumbprint -ne $pin) {
        throw "Signature Authenticode ou horodatage invalide pour $file."
    }
}
foreach ($file in @('LogisProAfrica_Setup.exe', 'LogisProAfrica_Portable.zip')) {
    $path = Join-Path $dist $file
    $expected = (Get-Content -LiteralPath "$path.sha256" -Raw).Split(' ')[0]
    if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $expected) {
        throw "Empreinte SHA-256 invalide pour $file."
    }
}
