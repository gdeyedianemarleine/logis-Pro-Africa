# Générer les clés VAULT_KEY et MFA_KEY
$VAULT_KEY = openssl rand -hex 32 | Out-String
$MFA_KEY = openssl rand -hex 32 | Out-String

# Enregistrer dans un fichier .env pour Vercel
$envContent = "VAULT_KEY=$VAULT_KEY`nMFA_KEY=$MFA_KEY`nBLOB_READ_WRITE_TOKEN=vercel_blob_rw_token_here"
$envContent | Out-File -FilePath ".env.vercel" -Encoding UTF8