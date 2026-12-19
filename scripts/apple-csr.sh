#!/usr/bin/env bash
# Generate a CSR on the publisher's workstation. No key material enters GitHub.
set -euo pipefail
umask 077
if [[ $# != 1 || ! -t 0 ]]; then
  echo "Usage interactif : bash scripts/apple-csr.sh /chemin/privé/nouveau-dossier" >&2
  exit 2
fi
repo=$(cd "$(dirname "$0")/.." && pwd -P)
parent=$(cd "$(dirname "$1")" && pwd -P)
dest="$parent/$(basename "$1")"
case "$dest" in "$repo"/*) echo "Choisissez un répertoire hors du projet." >&2; exit 2;; esac
mkdir -m 700 "$dest"
cd "$dest"
echo "Choisissez un mot de passe pour la clé privée. Saisissez ensuite l’identité du titulaire Apple Developer."
openssl genrsa -aes256 -out distribution.key 2048
openssl req -new -sha256 -key distribution.key -out distribution.certSigningRequest
openssl req -in distribution.certSigningRequest -noout -verify
echo "Envoyez uniquement distribution.certSigningRequest à Apple Developer. Conservez distribution.key dans le coffre de l’éditeur."
