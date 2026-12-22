#!/usr/bin/env bash
# Build all desktop targets: Windows (signed), Linux (AppImage + deb), macOS (zip, unsigned).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export PATH="$ROOT/build/tools:$PATH"

CERT_DIR="$ROOT/build/certs"
PFX="$CERT_DIR/selah-project-selfsigned.pfx"
CER="$CERT_DIR/selah-project-selfsigned.cer"
JSIGN="$ROOT/build/tools/jsign-6.0.jar"
VERSION="$(node -p "require('./package.json').version")"
SIGN_PFX="${SELAH_SIGN_PFX:-${CSC_LINK:-}}"
SIGN_PASS="${SELAH_SIGN_PASS:-${CSC_KEY_PASSWORD:-selah-local-build}}"

if [ -z "$SIGN_PFX" ]; then
  mkdir -p "$CERT_DIR"
  if [ ! -f "$PFX" ]; then
    echo "Generating self-signed Authenticode code-signing certificate..."
    openssl req -x509 -newkey rsa:3072 -sha256 -days 1095 -nodes \
      -keyout "$CERT_DIR/selah-project-selfsigned.key" \
      -out "$CER" \
      -subj "/CN=Selah Browser Project (Self-Signed)/O=Selah Browser Project" \
      -addext "basicConstraints=critical,CA:FALSE" \
      -addext "keyUsage=critical,digitalSignature" \
      -addext "extendedKeyUsage=codeSigning"
    openssl pkcs12 -export -out "$PFX" \
      -inkey "$CERT_DIR/selah-project-selfsigned.key" -in "$CER" -passout "pass:$SIGN_PASS"
    rm -f "$CERT_DIR/selah-project-selfsigned.key"
  fi
  SIGN_PFX="$PFX"
fi

export SELAH_SIGN_PFX="$SIGN_PFX"
export SELAH_SIGN_PASS="$SIGN_PASS"
export SELAH_SIGN_NAME="${SELAH_SIGN_NAME:-Selah Browser Project}"

npm run check

# Windows first (needs afterPack icon/signing), then mac/linux pure packaging.
env -u CSC_LINK -u CSC_KEY_PASSWORD CSC_IDENTITY_AUTO_DISCOVERY=false \
  npx electron-builder --win --x64 --publish never

if [ -f "$JSIGN" ] && [ -f "$SELAH_SIGN_PFX" ]; then
  for exe in "$ROOT/dist/Selah-Setup-$VERSION.exe" "$ROOT/dist/Selah-Portable-$VERSION.exe"; do
    if [ -f "$exe" ]; then
      echo "Authenticode-signing $(basename "$exe")..."
      java -jar "$JSIGN" \
        --keystore "$SELAH_SIGN_PFX" \
        --storetype PKCS12 \
        --storepass "$SELAH_SIGN_PASS" \
        --alg SHA-256 \
        --name "$SELAH_SIGN_NAME" \
        "$exe"
    fi
  done
fi

# macOS zip archives (unsigned; Gatekeeper/notarization requires an Apple Developer ID).
env -u CSC_LINK -u CSC_KEY_PASSWORD CSC_IDENTITY_AUTO_DISCOVERY=false \
  npx electron-builder --mac --publish never || echo "WARNING: mac packaging skipped/failed"

# Linux AppImage + deb.
env -u CSC_LINK -u CSC_KEY_PASSWORD CSC_IDENTITY_AUTO_DISCOVERY=false \
  npx electron-builder --linux --publish never

echo "Desktop build complete for version $VERSION"
ls -lh "$ROOT"/dist
