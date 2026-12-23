#!/usr/bin/env bash
# Pone google-services.json para compilar. Firebase da un archivo por descarga y solo sirve el que trae las dos apps (la de
# la tienda y la de prueba): el que se bajó después de agregarlas. Aquí se elige ese, sin mostrar su contenido.
set -euo pipefail
destino=android/app/google-services.json
for nombre in UNO DOS; do
  archivo=${!nombre:-}
  [ -n "$archivo" ] || { echo "$nombre: no está"; continue; }
  apps=$(node -pe 'JSON.parse(process.argv[1]).client.map((c) => c.client_info.android_client_info.package_name).sort().join(" ")' "$archivo" 2>/dev/null) || { echo "$nombre: no es el archivo completo"; malo=1; continue; }
  echo "$nombre: trae $apps"
  if [ "$apps" = "mx.condomia.app mx.condomia.app.prueba" ]; then printf '%s' "$archivo" >"$destino"; echo "Se usa $nombre"; exit 0; fi
  malo=1
done
[ -z "${malo:-}" ] || { echo "Ningún archivo trae las dos apps: hay que descargarlo de nuevo de Firebase."; exit 1; }
echo "Sin Firebase: la app compila, pero no le llegan avisos (README.md)."
