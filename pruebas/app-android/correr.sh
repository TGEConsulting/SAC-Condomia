#!/usr/bin/env bash
# El aviso para descargar la app de Android: a quién le sale, qué hace en cada equipo y que solo se publique el archivo anotado.
# Requiere «npm ci», playwright-core y CHROMIUM=<ruta de Chrome>. Todo con datos y un instalador inventados.
set -euo pipefail
cd "$(dirname "$0")/../.."
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=prueba SUPABASE_SERVICE_ROLE_KEY=servicio
json=src/lib/instalador-android.json
tmp=$(mktemp -d)
cp $json "$tmp/antes.json"
trap 'cp "$tmp/antes.json" $json; rm -rf "$tmp" public/app/Condomia-9.9.9.apk public/app/Condomia-10.0.0.apk; kill $(jobs -p) 2>/dev/null || true' EXIT
head -c 300000 /dev/urandom >"$tmp/Condomia-9.9.9.apk"
head -c 200000 /dev/urandom >"$tmp/Condomia-10.0.0.apk"
otra=$(sha256sum "$tmp/Condomia-10.0.0.apk" | cut -d' ' -f1)
huella=$(sha256sum "$tmp/Condomia-9.9.9.apk" | cut -d' ' -f1)
anotar() { printf '{"para":"%s","version":"9.9.9","codigo":999,"sha256":"%s","bytes":%s%s}' "$1" "$2" "${3:-300000}" "${4:-}" >$json; }
python3 -m http.server 54399 --bind 127.0.0.1 --directory "$tmp" >/dev/null 2>&1 &
export INSTALADOR_ANDROID_URL=http://127.0.0.1:54399/
sleep 1
bien() { echo "ok  $1"; }
anotar nadie "$huella"; node scripts/instalador-android.mjs && [ ! -e public/app/Condomia-9.9.9.apk ] && bien "sin encender no descarga nada"
anotar todos "${huella/${huella:0:4}/0000}"; ! node scripts/instalador-android.mjs 2>/dev/null && [ ! -e public/app/Condomia-9.9.9.apk ] && bien "otro archivo detiene la publicación"
anotar todos "$huella" 299999; ! node scripts/instalador-android.mjs 2>/dev/null && [ ! -e public/app/Condomia-9.9.9.apk ] && bien "otro tamaño detiene la publicación"
export CAPTURAS=${CAPTURAS:-$tmp/capturas}; mkdir -p "$CAPTURAS"
for para in ${ETAPAS:-todos residentes dos prueba nadie}; do
  if [ $para = dos ]; then anotar residentes "$huella" 300000 ',"prueba":{"version":"10.0.0","codigo":1000,"sha256":"'"$otra"'","bytes":200000}'; else anotar $para "$huella"; fi
  npm run build >"$tmp/build.txt" 2>&1 || { tail -30 "$tmp/build.txt"; exit 1; }
  [ $para = nadie ] || cmp public/app/Condomia-9.9.9.apk "$tmp/Condomia-9.9.9.apk"
  PARA=$para HUELLA=$huella node pruebas/app-android/navegador.mjs
done
