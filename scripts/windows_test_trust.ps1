param([switch]$Cleanup)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'Only temporary GitHub-hosted Windows runners are supported.'
}
$marker = Join-Path $env:RUNNER_TEMP 'logis-added-signer.txt'
if ($Cleanup) {
    if (Test-Path -LiteralPath $marker) {
        $id = (Get-Content -LiteralPath $marker -Raw).Trim()
        if ($id -notmatch '^[0-9A-F]{40}$') { throw 'Bad certificate identifier.' }
        $path = "Cert:\LocalMachine\Root\$id"
        if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
        Remove-Item -LiteralPath $marker
    }
    return
}
$bytes = [Convert]::FromBase64String($env:WINDOWS_PFX_BASE64)
try {
    $cert = [Security.Cryptography.X509Certificates.X509Certificate2]::new(
        $bytes, $env:WINDOWS_PFX_PASSWORD, [Security.Cryptography.X509Certificates.X509KeyStorageFlags]::EphemeralKeySet)
    $pin = $cert.GetCertHashString([Security.Cryptography.HashAlgorithmName]::SHA256)
    $eku = $cert.Extensions['2.5.29.37']
    $basic = $cert.Extensions['2.5.29.19']
    if ($pin -ne $env:WINDOWS_SELF_SIGNED_SHA256 -or $cert.Subject -ne $cert.Issuer -or
        -not $cert.HasPrivateKey -or -not $basic -or $basic.CertificateAuthority -or
        -not $eku -or $eku.EnhancedKeyUsages.Count -ne 1 -or
        $eku.EnhancedKeyUsages[0].Value -ne '1.3.6.1.5.5.7.3.3') {
        throw 'Expected a pinned self-issued, non-CA code signing certificate.'
    }
    $public = [Security.Cryptography.X509Certificates.X509Certificate2]::new($cert.RawData)
    $store = [Security.Cryptography.X509Certificates.X509Store]::new('Root','LocalMachine')
    try {
        $store.Open('ReadWrite')
        if (-not (Test-Path -LiteralPath "Cert:\LocalMachine\Root\$($cert.Thumbprint)")) {
            Set-Content -LiteralPath $marker -Value $cert.Thumbprint -Encoding ascii
            $store.Add($public)
        }
    } finally {
        $store.Dispose()
        $public.Dispose()
    }
} finally {
    if (Get-Variable cert -Scope Local -ErrorAction SilentlyContinue) { if ($cert) { $cert.Dispose() } }
    [Array]::Clear($bytes,0,$bytes.Length)
}
