#!/usr/bin/env bash
# Verify the same public signing identity as v3.0.0, which Android requires
# for upgrading the direct APK without deleting app data.
set -euo pipefail
expected=146d325562d71ee1e27565395d41ef08bc01764a22b0b1ecc42c4c1c85b75a37
case "${1:-}" in
  distribution)
    : "${2:?APK attendu}" "${3:?AAB attendu}"
    aapt="${ANDROID_HOME:?}/build-tools/35.0.0/aapt2"
    permissions=$("$aapt" dump permissions "$2")
    grep -Fq 'package: com.logisproafrica.app' <<< "$permissions"
    if ! grep -Fq 'android.permission.REQUEST_INSTALL_PACKAGES' <<< "$permissions"; then
      echo 'Permission de mise à jour absente de l’APK direct.' >&2
      exit 1
    fi
    # The AAB stores its base manifest as protobuf. Permission strings are
    # encoded literally as UTF-8. Drain unzip completely to detect corruption.
    manifest=$(mktemp)
    trap 'rm -f "$manifest"' EXIT
    unzip -p "$3" base/manifest/AndroidManifest.xml > "$manifest"
    test -s "$manifest"
    if grep -aFq 'android.permission.REQUEST_INSTALL_PACKAGES' "$manifest"; then
      echo 'Permission d’installation directe interdite dans le paquet Play.' >&2
      exit 1
    fi
    echo 'Permissions APK et Play vérifiées.'
    exit 0
    ;;
  key)
    : "${ANDROID_KEYSTORE_PATH:?}" "${ANDROID_KEY_ALIAS:?}" "${ANDROID_KEYSTORE_PASS:?}"
    actual=$(keytool -exportcert -keystore "$ANDROID_KEYSTORE_PATH" -alias "$ANDROID_KEY_ALIAS" \
      -storepass:env ANDROID_KEYSTORE_PASS | sha256sum | cut -d' ' -f1)
    ;;
  apk)
    : "${2:?APK attendu}"
    signer="${ANDROID_HOME:?}/build-tools/35.0.0/apksigner"
    metadata=$("$signer" verify --print-certs "$2")
    actual=$(sed -nE 's/^Signer #[0-9]+ certificate SHA-256 digest: ([a-fA-F0-9]+)$/\1/p' <<< "$metadata")
    ;;
  bundle)
    : "${2:?AAB attendu}"
    if ! jarsigner -J-Duser.language=en -verify "$2" | grep -Fi 'jar verified.' >/dev/null; then
      echo 'Signature du bundle Android absente ou invalide.' >&2
      exit 1
    fi
    actual=$(keytool -printcert -jarfile "$2" -rfc | openssl x509 -outform DER | sha256sum | cut -d' ' -f1)
    ;;
  certificate)
    # Local check of an exported public DER certificate only.
    actual=$(sha256sum "${2:?Certificat DER attendu}" | cut -d' ' -f1)
    ;;
  *) echo 'Usage: build_verify_android.sh distribution fichier.apk fichier.aab | key | apk fichier.apk | bundle fichier.aab | certificate fichier.der' >&2; exit 2 ;;
esac
if [[ "${actual,,}" != "$expected" ]]; then
  echo "Certificat Android différent de celui de l'APK direct v3.0.0, mise à niveau incompatible." >&2
  exit 1
fi
echo 'Identité Android de la version originale confirmée.'
