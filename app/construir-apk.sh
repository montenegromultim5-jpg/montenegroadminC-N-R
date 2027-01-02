#!/usr/bin/env bash
# Construye la APK firmada de Montenegro a partir de la página de ../web (la misma que se publica como index.html)
#
# Uso:
#   FIRMA_PROPS=/ruta/a/firma.properties ./construir-apk.sh
#
# firma.properties (NO se sube al repositorio) contiene:
#   storeFile=/ruta/a/montenegro-firma.jks
#   storePassword=...
#   keyAlias=montenegro
#   keyPassword=...
set -euo pipefail
cd "$(dirname "$0")"

export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
: "${FIRMA_PROPS:?Indica FIRMA_PROPS con la ruta a firma.properties (la llave de firma)}"
[ -f "$FIRMA_PROPS" ] || { echo "No existe $FIRMA_PROPS"; exit 1; }

[ -d node_modules ] || npm ci
(cd ../web && { [ -d node_modules ] || npm ci; } && npm run build)
node scripts/preparar-web.mjs
npx cap sync android

VERSION_WEB="$(cat www/version.txt)"
FECHA="$(date +%Y-%m-%d)"
VERSION_CODE=$(( $(date +%s) / 60 - 29000000 ))   # minutos: siempre crece
VERSION_NAME="${VERSION_WEB} (${FECHA})"

echo "sdk.dir=$ANDROID_HOME" > android/local.properties
(cd android && ./gradlew --no-daemon -q --max-workers=2 assembleRelease \
   -PversionCode="$VERSION_CODE" -PversionName="$VERSION_NAME" -PfirmaProps="$FIRMA_PROPS")

mkdir -p salida
DESTINO="salida/Montenegro-${VERSION_WEB}-${FECHA}.apk"
cp android/app/build/outputs/apk/release/app-release.apk "$DESTINO"
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify "$DESTINO"
# Datos para publicar la actualización (scripts/publicar-actualizacion.mjs)
printf '{"apk":"%s","version":"%s","versionCode":%s,"fecha":"%s"}\n' "$DESTINO" "$VERSION_WEB" "$VERSION_CODE" "$FECHA" > salida/ultima.json
echo "APK lista: app/$DESTINO  (versionCode $VERSION_CODE, versión $VERSION_NAME)"
