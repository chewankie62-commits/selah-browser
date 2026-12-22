#!/usr/bin/env bash
# Build the Selah Android APK without Gradle:
#   aapt2 (resources+manifest) -> javac (android.jar) -> d8 (dex) -> zip -> zipalign -> apksigner
# Output: dist/Selah-<version>.apk (signed with the project release keystore).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

VERSION="$(node -p "require('./package.json').version")"
SDK="$ROOT/android-sdk"
BT="$SDK/build-tools/34.0.0"
PLATFORM="$SDK/platforms/android-34/android.jar"
PROJ="$ROOT/android"
OUT="$ROOT/android/build"

mkdir -p "$OUT"

echo "[1/6] Generating Android assets from shared data..."
node scripts/gen-android-assets.js

echo "[2/6] Compiling resources with aapt2..."
rm -rf "$OUT/res" "$OUT/gen" "$OUT/obj" "$OUT/classes.dex"
mkdir -p "$OUT/res" "$OUT/gen" "$OUT/obj"
"$BT/aapt2" compile --dir "$PROJ/res" -o "$OUT/res.zip"
"$BT/aapt2" link \
  -I "$PLATFORM" \
  --manifest "$PROJ/AndroidManifest.xml" \
  --java "$OUT/gen" \
  -A "$PROJ/assets" \
  -o "$OUT/base.apk" \
  "$OUT/res.zip"

echo "[3/6] Compiling Java sources..."
java -jar "$ROOT/build/tools/ecj.jar" -source 1.8 -target 1.8 -encoding UTF-8 \
  -bootclasspath "$PLATFORM" \
  -classpath "$PLATFORM" \
  -d "$OUT/obj" \
  -nowarn \
  $(find "$PROJ/java" -name '*.java') \
  $(find "$OUT/gen" -name 'R.java')

echo "[4/6] Dexing with d8..."
"$BT/d8" --release --lib "$PLATFORM" --min-api 24 \
  --output "$OUT" $(find "$OUT/obj" -name '*.class')

echo "[5/6] Packaging APK..."
cd "$OUT"
rm -f unsigned.apk aligned.apk
cp base.apk unsigned.apk
zip -qj unsigned.apk classes.dex
"$BT/zipalign" -f -p 4 unsigned.apk aligned.apk
cd "$ROOT"

echo "[6/6] Signing APK..."
if [ ! -f "$PROJ/selah-release.keystore" ]; then
  keytool -genkeypair -keystore "$PROJ/selah-release.keystore" -alias selah \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass selah-android-2026 -keypass selah-android-2026 \
    -dname "CN=Selah Browser Project, O=Selah Browser Project"
fi

mkdir -p "$ROOT/dist"
"$BT/apksigner" sign \
  --ks "$PROJ/selah-release.keystore" \
  --ks-key-alias selah \
  --ks-pass pass:selah-android-2026 \
  --out "$ROOT/dist/Selah-$VERSION.apk" \
  "$OUT/aligned.apk"

"$BT/apksigner" verify "$ROOT/dist/Selah-$VERSION.apk"
echo "APK built and signed: dist/Selah-$VERSION.apk"
ls -lh "$ROOT/dist/Selah-$VERSION.apk"
