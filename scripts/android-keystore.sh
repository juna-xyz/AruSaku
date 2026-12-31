#!/usr/bin/env bash
# Creates the Android signing key, once, outside the repository. Run it yourself: whoever holds this
# key can publish updates that phones accept as AruSaku, and a lost key cannot be replaced.
set -euo pipefail
umask 077

dir="${ARUSAKU_SIGNING_DIR:-$HOME/.config/arusaku}"
key="$dir/arusaku-release.p12"
properties="$dir/signing.properties"
keytool="${JAVA_HOME:-$HOME/Android/jdk}/bin/keytool"
[ -x "$keytool" ] || keytool=keytool

certificate="${ARUSAKU_CERTIFICATE:-$(dirname "$0")/../android/release-certificate.sha256}"

if [ -e "$key" ] || [ -e "$properties" ]; then
  echo "Kunci sudah ada di $dir. Tidak ada yang diubah." >&2
  exit 1
fi
# Phones refuse an update signed with another key, and uninstalling erases the records.
if [ -s "$certificate" ]; then
  echo "AruSaku sudah dirilis dengan kunci lain ($certificate)." >&2
  echo "Pulihkan salinan kunci itu ke $dir. Kunci baru tidak bisa memperbarui aplikasi yang sudah terpasang." >&2
  exit 1
fi

mkdir -p "$dir"
chmod 700 "$dir"
# Handed over through the environment, so it never shows up in the process list.
KEY_PASSWORD="$(head -c 32 /dev/urandom | base64 | tr -d '/+=\n')"
export KEY_PASSWORD
"$keytool" -genkeypair -keystore "$key" -storetype PKCS12 -alias arusaku \
  -keyalg RSA -keysize 4096 -sigalg SHA256withRSA -validity 36500 \
  -dname 'CN=Juna (juna-xyz), OU=AruSaku' \
  -storepass:env KEY_PASSWORD -keypass:env KEY_PASSWORD 2>/dev/null
printf 'storeFile=%s\nstorePassword=%s\nkeyAlias=arusaku\n' "$(basename "$key")" "$KEY_PASSWORD" >"$properties"

# Public. The release script refuses anything signed with another key.
fingerprint="$("$keytool" -J-Duser.language=en -list -v -keystore "$key" -alias arusaku -storepass:env KEY_PASSWORD |
  sed -n 's/^.*SHA256: //p' | tr -d ':' | tr 'A-F' 'a-f')"
echo "$fingerprint" >"$certificate"

echo "Kunci dibuat di $dir"
echo "Sidik jari SHA-256: $fingerprint"
cat <<TEXT

Simpan salinan KEDUA file ini di tempat aman di luar komputer ini (mis. pengelola password):
  $key
  $properties
Tanpa keduanya, AruSaku yang sudah terpasang tidak akan pernah bisa diperbarui.
TEXT
