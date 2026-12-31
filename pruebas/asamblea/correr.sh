#!/usr/bin/env bash
# La videoconferencia completa, sin cuentas ni llaves reales. Requiere PostgreSQL (PGHOST, PGPORT, PGUSER), Google Chrome (o
# CHROMIUM=ruta), livekit-server --dev en :7880, y «npm ci» y «npm install --no-save playwright-core» ya hechos.
# CASAS=20 prueba con más casas a la vez.
set -euo pipefail
cd "$(dirname "$0")/../.."
export NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=anonima SUPABASE_SERVICE_ROLE_KEY=servicio PGDATABASE=prueba_asamblea
bash pruebas/asamblea/preparar.sh
[ -n "${SIN_COMPILAR:-}" ] || npx next build | tail -3
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
mkdir -p resultados
node pruebas/voz/puente.mjs >resultados/puente.txt 2>&1 &
# devkey y secret son las llaves públicas de «livekit-server --dev».
# El cupo se llena justo con las casas de la prueba y la administración.
export ASAMBLEA_MAX_CONEXIONES=$((${CASAS:-6} + 1))
LIVEKIT_URL=ws://localhost:7880 LIVEKIT_API_KEY=devkey LIVEKIT_API_SECRET=secret node node_modules/next/dist/bin/next start -p 3100 >resultados/condomia.txt 2>&1 &
curl -s --retry 30 --retry-delay 1 --retry-connrefused -o /dev/null http://localhost:3100/login
node pruebas/asamblea/navegador.mjs || { tail -n 20 resultados/puente.txt resultados/condomia.txt; exit 1; }
