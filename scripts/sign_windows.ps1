param(
    [Parameter(Mandatory)][string]$Path,
    [string]$ThumbprintFile,
    [string]$ExpectedThumbprint
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if (-not $env:WINDOWS_PFX_BASE64 -and -not $env:WINDOWS_PFX_PASSWORD) {
    if ($ExpectedThumbprint) { throw "Le lanceur est signé. Le même certificat est requis pour l’installateur." }
    return
}
if (-not $env:WINDOWS_PFX_BASE64 -or -not $env:WINDOWS_PFX_PASSWORD) {
    throw 'WINDOWS_PFX_BASE64 et WINDOWS_PFX_PASSWORD doivent être fournis ensemble.'
}
$certificate = $null
$bytes = $null
try {
    try {
        $bytes = [Convert]::FromBase64String($env:WINDOWS_PFX_BASE64)
        $certificate = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new($bytes, $env:WINDOWS_PFX_PASSWORD)
    } catch {
        throw 'Certificat Windows illisible. Vérifiez le PFX encodé en base64 et son mot de passe.'
    }
    if (-not $certificate.HasPrivateKey) { throw 'Clé privée de signature absente du PFX.' }
    $now = Get-Date
    if ($now -lt $certificate.NotBefore -or $now -gt $certificate.NotAfter) {
        throw 'Certificat de signature Windows expiré ou pas encore valide.'
    }
    $eku = $certificate.Extensions['2.5.29.37']
    if (-not $eku -or '1.3.6.1.5.5.7.3.3' -notin $eku.EnhancedKeyUsages.Value) {
        throw 'Certificat incompatible. Le certificat doit autoriser la signature de code.'
    }
    if ($ExpectedThumbprint -and $certificate.Thumbprint -ne $ExpectedThumbprint) {
        throw "Le lanceur et l’installateur doivent utiliser le même certificat."
    }
    Set-AuthenticodeSignature -LiteralPath $Path -Certificate $certificate -HashAlgorithm SHA256 -TimestampServer 'http://timestamp.digicert.com' | Out-Null
    $signature = Get-AuthenticodeSignature -LiteralPath $Path
    if ($signature.Status -ne 'Valid' -or -not $signature.TimeStamperCertificate -or
        $signature.SignerCertificate.Thumbprint -ne $certificate.Thumbprint) {
        throw "Signature ou horodatage invalide pour $Path"
    }
    if ($ThumbprintFile) {
        Set-Content -LiteralPath $ThumbprintFile -Value $certificate.Thumbprint -Encoding ASCII
    }
} finally {
    if ($certificate) { $certificate.Dispose() }
    if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
}
