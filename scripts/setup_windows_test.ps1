# Windows PowerShell 5.1. No administrator rights required.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$repo = 'gdeyedianemarleine/logis-Pro-Africa'
$folder = Join-Path $env:LOCALAPPDATA 'LogisProAfrica-Signature'
$pfx = Join-Path $folder 'Logis-Test.pfx'
$cer = Join-Path $folder 'Logis-Test.cer'
New-Item -Type Directory -Force -Path $folder | Out-Null
if (-not (Test-Path -LiteralPath $pfx)) {
    if (Test-Path -LiteralPath $cer) { throw 'Restaurez le PFX depuis votre sauvegarde.' }
    Write-Host 'Creation unique. Conservez le mot de passe dans votre gestionnaire de mots de passe.'
    if ((Read-Host 'Tapez CREER pour generer une nouvelle cle de test') -cne 'CREER') { return }
}
$secure = Read-Host 'Mot de passe PFX (20 caracteres minimum, ASCII sans espace)' -AsSecureString
try {
    $pass = [Net.NetworkCredential]::new('', $secure).Password
    if ($pass -cnotmatch '^[!-~]{20,128}$') { throw 'Utilisez 20 a 128 caracteres ASCII sans espace.' }
    if (-not (Test-Path -LiteralPath $pfx)) {
        $again = Read-Host 'Confirmez le mot de passe' -AsSecureString
        if ([Net.NetworkCredential]::new('', $again).Password -cne $pass) { throw 'Mots de passe differents.' }
        $options = @{
            Type='CodeSigningCert'
            Subject='CN=LOGIS PRO AFRICA - TEST'
            CertStoreLocation='Cert:\CurrentUser\My'
            KeyAlgorithm='RSA'
            KeyLength=3072
            HashAlgorithm='SHA256'
            KeyExportPolicy='Exportable'
            NotAfter=(Get-Date).AddYears(2)
            TextExtension=@('2.5.29.19={critical}{text}ca=0')
        }
        $cert = New-SelfSignedCertificate @options
        Export-PfxCertificate -Cert $cert -FilePath $pfx -Password $secure -ChainOption EndEntityCertOnly -NoClobber | Out-Null
    }
    $cert = [Security.Cryptography.X509Certificates.X509Certificate2]::new($pfx, $secure)
    $sha = [Security.Cryptography.SHA256]::Create()
    $pin = [BitConverter]::ToString($sha.ComputeHash($cert.RawData)).Replace('-','')
    if (Test-Path -LiteralPath $cer) {
        if ((Get-FileHash -LiteralPath $cer).Hash -ne $pin) { throw 'Le certificat public ne correspond pas au PFX.' }
    } else { [IO.File]::WriteAllBytes($cer,$cert.RawData) }
    Write-Host "Dossier a sauvegarder hors du projet : $folder"
    Write-Host "SHA256 public : $pin"
    Write-Host "Expiration : $($cert.NotAfter)"
    if ($cert.NotAfter -le (Get-Date)) { throw 'Certificat expire.' }
    gh auth status --hostname github.com
    if ($LASTEXITCODE) { throw 'Connectez-vous avec gh auth login.' }
    Write-Host "Destination : github.com/$repo"
    Write-Host 'Verifiez les workflows et les droits du depot. Les deux secrets Windows seront crees ou remplaces.'
    if ((Read-Host 'Tapez CONFIGURER pour envoyer les secrets ou Entree pour terminer') -cne 'CONFIGURER') { return }
    gh variable set WINDOWS_SELF_SIGNED_SHA256 --body $pin --repo $repo
    if ($LASTEXITCODE) { throw 'Echec variable WINDOWS_SELF_SIGNED_SHA256.' }
    $pass | gh secret set WINDOWS_PFX_PASSWORD --repo $repo
    if ($LASTEXITCODE) { throw 'Echec secret WINDOWS_PFX_PASSWORD.' }
    [Convert]::ToBase64String([IO.File]::ReadAllBytes($pfx)) | gh secret set WINDOWS_PFX_BASE64 --repo $repo
    if ($LASTEXITCODE) { throw 'Echec secret WINDOWS_PFX_BASE64.' }
    Write-Host 'Configuration Windows envoyee. Aucune publication lancee par cet assistant.'
} finally {
    $pass = $null
    $secure.Dispose()
}
