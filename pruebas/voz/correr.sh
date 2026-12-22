#!/usr/bin/env bash
# Prueba completa de la voz, sin cuentas ni llaves reales. Requiere PostgreSQL (PGHOST, PGPORT, PGUSER), Google Chrome,
# livekit-server escuchando en :7880 con --dev, y «npm ci» y «npm install --no-save playwright-core» ya hechos.
set -euo pipefail
cd "$(dirname "$0")/../.."
export NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=anonima SUPABASE_SERVICE_ROLE_KEY=servicio PGDATABASE=prueba_voz
bash pruebas/voz/preparar.sh
[ -n "${SIN_COMPILAR:-}" ] || npx next build | tail -3
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
mkdir -p resultados
node pruebas/voz/puente.mjs >resultados/puente.txt 2>&1 &
# devkey y secret son las llaves públicas de «livekit-server --dev».
LIVEKIT_URL=ws://localhost:7880 LIVEKIT_API_KEY=devkey LIVEKIT_API_SECRET=secret npx next start -p 3100 >resultados/condomia.txt 2>&1 &
npx next start -p 3101 >resultados/condomia-sin-voz.txt 2>&1 &
for p in 3100 3101; do curl -s --retry 30 --retry-delay 1 --retry-connrefused -o /dev/null "http://localhost:$p/login"; done
node pruebas/voz/hablar.mjs || { tail -20 resultados/puente.txt resultados/condomia.txt; exit 1; }
