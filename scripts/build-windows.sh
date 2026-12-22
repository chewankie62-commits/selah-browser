#!/usr/bin/env bash
set -euo pipefail

# Build and Authenticode-sign the Windows x64 installer and portable .exe.
# Pass SELAH_SIGN_PFX / SELAH_SIGN_PASS (or CSC_LINK / CSC_KEY_PASSWORD) to use
# a commercial OV/EV code-signing certificate; otherwise generates a local
# self-signed Authenticode certificate in build/certs/.

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
VERSION="$(node -p "require('./package.json').version")"

CERT_DIR="$ROOT/build/certs"
PFX="$CERT_DIR/selah-project-selfsigned.pfx"
CER="$CERT_DIR/selah-project-selfsigned.cer"
JSIGN="$ROOT/build/tools/jsign-6.0.jar"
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
    openssl pkcs12 -export \
      -out "$PFX" \
      -inkey "$CERT_DIR/selah-project-selfsigned.key" \
      -in "$CER" \
      -passout "pass:$SIGN_PASS"
    rm -f "$CERT_DIR/selah-project-selfsigned.key"
  fi
  SIGN_PFX="$PFX"
fi

export SELAH_SIGN_PFX="$SIGN_PFX"
export SELAH_SIGN_PASS="$SIGN_PASS"
export SELAH_SIGN_NAME="${SELAH_SIGN_NAME:-Selah Browser Project}"
if [ "$SELAH_SIGN_PFX" != "$PFX" ]; then
  export SELAH_TIMESTAMP_URL="${SELAH_TIMESTAMP_URL:-http://timestamp.digicert.com}"
fi

npm run check

# Unset CSC_LINK during electron-builder on Linux so NSIS does not invoke Wine;
# afterPack and the step below sign all .exe artifacts natively via jsign.
env -u CSC_LINK -u CSC_KEY_PASSWORD CSC_IDENTITY_AUTO_DISCOVERY=false \
  npx electron-builder --win --x64 --publish never

if [ -f "$JSIGN" ] && [ -f "$SELAH_SIGN_PFX" ]; then
  for exe in "$ROOT/dist/Selah-Setup-${VERSION}.exe" "$ROOT/dist/Selah-Portable-${VERSION}.exe"; do
    if [ -f "$exe" ]; then
      echo "Authenticode-signing $(basename "$exe")..."
      args=(
        -jar "$JSIGN"
        --keystore "$SELAH_SIGN_PFX"
        --storetype PKCS12
        --storepass "$SELAH_SIGN_PASS"
        --alg SHA-256
        --name "$SELAH_SIGN_NAME"
      )
      if [ -n "${SELAH_TIMESTAMP_URL:-}" ]; then
        args+=(--tsaurl "$SELAH_TIMESTAMP_URL" --tsmode RFC3161)
      fi
      if [ -n "${SELAH_PUBLISHER_URL:-}" ]; then
        args+=(--url "$SELAH_PUBLISHER_URL")
      fi
      java "${args[@]}" "$exe"
    fi
  done
fi

echo "Verifying PE Authenticode signatures..."
python3 - "$ROOT/dist/Selah-Setup-$VERSION.exe" "$ROOT/dist/Selah-Portable-$VERSION.exe" "$ROOT/dist/win-unpacked/Selah.exe" <<'PY'
import struct, sys, os
for p in sys.argv[1:]:
    if not os.path.isfile(p):
        continue
    with open(p, 'rb') as f:
        data = f.read()
    pe_off = struct.unpack_from('<I', data, 0x3c)[0]
    assert data[pe_off:pe_off+4] == b'PE\x00\x00', f'Not PE: {p}'
    opt_off = pe_off + 24
    magic = struct.unpack_from('<H', data, opt_off)[0]
    dd_off = opt_off + (112 if magic == 0x20b else 96)
    sec_addr, sec_size = struct.unpack_from('<II', data, dd_off + 4 * 8)
    print(f"  {os.path.basename(p):32s} size={len(data)/(1024*1024):6.1f} MB  authenticode_table={sec_size} bytes")
    assert sec_size > 0, f"Missing Authenticode signature on {p}"
PY

echo "Build complete. Artifacts in: $ROOT/dist"
ls -lh "$ROOT/dist"/*.exe
ln -f "$ROOT/dist/Selah-Setup-$VERSION.exe" "$ROOT/Selah-Setup-$VERSION.exe"
ln -f "$ROOT/dist/Selah-Portable-$VERSION.exe" "$ROOT/Selah-Portable-$VERSION.exe"
echo "Convenience copies are available at the workspace root."
