#!/usr/bin/env bash
# Firma el instalador y dice qué anotar en src/lib/instalador-android.json. Uso: firmar.sh <apk sin firmar> <carpeta de salida>
# FIRMA_ANDROID: el archivo .pfx en base64. FIRMA_ANDROID_CLAVE: su contraseña. Los crea crear-firma.ps1 en la computadora del dueño.
set -euo pipefail
sin_firma=$1
salida=$2
: "${FIRMA_ANDROID:?Falta el secreto FIRMA_ANDROID (docs/APP_ANDROID.md)}" "${FIRMA_ANDROID_CLAVE:?Falta el secreto FIRMA_ANDROID_CLAVE}"
export FIRMA_ANDROID_CLAVE
herramientas=$(ls -d "${ANDROID_HOME:?}"/build-tools/*/ | sort -V | tail -1)
firma=$(mktemp)
trap 'rm -f "$firma"' EXIT
tr -d '[:space:]' <<<"$FIRMA_ANDROID" | base64 -d >"$firma"
mkdir -p "$salida"
"$herramientas/apksigner" sign --ks "$firma" --ks-type PKCS12 --ks-pass env:FIRMA_ANDROID_CLAVE --out "$salida/app.apk" "$sin_firma"
rm -f "$salida/app.apk.idsig"
"$herramientas/apksigner" verify --print-certs "$salida/app.apk" | grep SHA-256
datos=$("$herramientas/aapt2" dump badging "$salida/app.apk")
grep -E "^package|[sS]dkVersion|native-code" <<<"$datos"
if grep -qE "testonly|application-debuggable" -i <<<"$datos"; then echo "Es una versión de desarrollo: no se reparte"; exit 1; fi
version=$(sed -nE "s/^package: name='mx.condomia.app' versionCode='([0-9]+)' versionName='([0-9.]+)'.*/\1 \2/p" <<<"$datos")
[ -n "$version" ] || { echo "No es la app de Condomia"; exit 1; }
read -r codigo nombre <<<"$version"
mv "$salida/app.apk" "$salida/Condomia-$nombre.apk"
echo "Para src/lib/instalador-android.json:"
printf '{\n  "para": "prueba",\n  "version": "%s",\n  "codigo": %s,\n  "sha256": "%s",\n  "bytes": %s\n}\n' "$nombre" "$codigo" "$(sha256sum "$salida/Condomia-$nombre.apk" | cut -d' ' -f1)" "$(stat -c %s "$salida/Condomia-$nombre.apk")"
