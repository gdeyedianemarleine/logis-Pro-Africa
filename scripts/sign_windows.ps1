param([Parameter(Mandatory)][string]$Path, [string]$ThumbprintFile)

$ErrorActionPreference = 'Stop'
if (-not $env:WINDOWS_PFX_BASE64 -and -not $env:WINDOWS_PFX_PASSWORD) { return }
if (-not $env:WINDOWS_PFX_BASE64 -or -not $env:WINDOWS_PFX_PASSWORD) {
    throw 'WINDOWS_PFX_BASE64 et WINDOWS_PFX_PASSWORD doivent être fournis ensemble.'
}
$bytes = [Convert]::FromBase64String($env:WINDOWS_PFX_BASE64)
$certificate = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new($bytes, $env:WINDOWS_PFX_PASSWORD)
try {
    $signature = Set-AuthenticodeSignature -FilePath $Path -Certificate $certificate -HashAlgorithm SHA256 -TimestampServer 'http://timestamp.digicert.com'
    if ($signature.Status -ne 'Valid' -or -not $signature.TimeStamperCertificate) {
        throw "Signature ou horodatage invalide pour $Path"
    }
    if ($ThumbprintFile) {
        Set-Content -Path $ThumbprintFile -Value $certificate.Thumbprint -Encoding ASCII
    }
} finally {
    $certificate.Dispose()
}
