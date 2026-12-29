#!/usr/bin/env bash
# Arma el paquete que se sube a Google Play, lo firma y revisa lo que Google revisa. Uso, dentro de movil/: tienda.sh <carpeta de salida>
# Usa la misma firma que el instalador de Condomia (FIRMA_ANDROID y FIRMA_ANDROID_CLAVE): por eso quien ya la descargó no tiene que
# quitarla. Deja dos archivos: el .aab para Google y un .apk hecho con ese mismo paquete, para probarlo.
set -euo pipefail
salida=$(realpath -m "$1")
: "${FIRMA_ANDROID:?Falta el secreto FIRMA_ANDROID (docs/APP_ANDROID.md)}" "${FIRMA_ANDROID_CLAVE:?Falta el secreto FIRMA_ANDROID_CLAVE}"
export FIRMA_ANDROID_CLAVE
herramientas=$(ls -d "${ANDROID_HOME:?}"/build-tools/*/ | sort -V | tail -1)
mkdir -p "$salida"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# Google Play manda a cada celular solo lo de su procesador: x86_64 no pesa más y es el que se prueba en el emulador.
(cd android && ./gradlew --no-daemon -q :app:bundleRelease :app:packageReleaseUniversalApk -Ptienda -Pabis=arm64-v8a,armeabi-v7a,x86_64)
aab=android/app/build/outputs/bundle/release/app-release.aab
apk=$(find android/app/build/outputs/apk_from_bundle -name '*universal*.apk' | head -1)

tr -d '[:space:]' <<<"$FIRMA_ANDROID" | base64 -d >"$tmp/firma"
alias=$(keytool -list -v -keystore "$tmp/firma" -storetype PKCS12 -storepass:env FIRMA_ANDROID_CLAVE | sed -nE 's/^Alias name: //p' | head -1)
cp "$aab" "$tmp/app.aab"
jarsigner -keystore "$tmp/firma" -storetype PKCS12 -storepass:env FIRMA_ANDROID_CLAVE -sigalg SHA256withRSA -digestalg SHA-256 "$tmp/app.aab" "$alias" >/dev/null
jarsigner -verify "$tmp/app.aab" | grep -q '^jar verified' || { echo "El paquete no quedó firmado"; exit 1; }
"$herramientas/apksigner" sign --ks "$tmp/firma" --ks-type PKCS12 --ks-pass env:FIRMA_ANDROID_CLAVE --out "$tmp/app.apk" "$apk"
"$herramientas/apksigner" verify --print-certs "$tmp/app.apk" | grep SHA-256

falla() { echo "NO se puede subir: $1"; exit 1; }
datos=$("$herramientas/aapt2" dump badging "$tmp/app.apk")
grep -E "^package|[sS]dkVersion|native-code" <<<"$datos"
nombre=$(sed -nE "s/^package: name='mx.condomia.app' versionCode='[0-9]+' versionName='([0-9.]+)'.*/\1/p" <<<"$datos")
[ -n "$nombre" ] || falla "no es la app de Condomia"
! grep -qiE 'testonly|application-debuggable' <<<"$datos" || falla "es una versión de desarrollo"

# Los permisos se le declaran a Google uno por uno (docs/GOOGLE_PLAY.md). Si una librería agrega otro, aquí se detiene.
sed -nE "s/^uses-permission: name='([^']+)'.*/\1/p" <<<"$datos" | sort -u >"$tmp/permisos"
echo "== Permisos"; cat "$tmp/permisos"
diff <(sort permisos-tienda.txt) "$tmp/permisos" || falla "los permisos no son los declarados en movil/permisos-tienda.txt"

mkdir "$tmp/dentro"
unzip -q "$tmp/app.apk" -d "$tmp/dentro"
! grep -lF condomia.apk "$tmp"/dentro/*.dex || falla "todavía trae la descarga desde Condomia"
echo "ok  no trae la descarga por fuera de la tienda"
# Google pide que las librerías sirvan en celulares con páginas de memoria de 16 KB.
for so in "$tmp"/dentro/lib/{arm64-v8a,x86_64}/*.so; do
  for a in $(readelf -lW "$so" | awk '$1 == "LOAD" { print $NF }'); do [ $((a)) -ge 16384 ] || falla "$(basename "$so") no sirve con páginas de 16 KB"; done
done
"$herramientas/zipalign" -c -P 16 4 "$tmp/app.apk" >/dev/null || falla "el .apk no está alineado a 16 KB"
echo "ok  sirve en celulares con páginas de 16 KB"
[ -s android/app/google-services.json ] || falla "falta el dato de Firebase: no llegarían avisos"

mv "$tmp/app.aab" "$salida/Condomia-$nombre-GooglePlay.aab"
mv "$tmp/app.apk" "$salida/Condomia-$nombre-GooglePlay.apk"
ls -l "$salida"
