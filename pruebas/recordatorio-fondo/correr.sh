#!/usr/bin/env bash
# Prueba completa del recordatorio programado, sin correos reales. Requiere PostgreSQL (PGHOST, PGPORT, PGUSER) y «npm ci».
set -euo pipefail
cd "$(dirname "$0")/../.."
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=anonima SUPABASE_SERVICE_ROLE_KEY=servicio CRON_SECRET=secreto RESEND_API_KEY=prueba PGDATABASE=prueba_fondo
export RESEND_BITACORA; RESEND_BITACORA=$(mktemp)
bash pruebas/recordatorio-fondo/preparar.sh
[ -n "${SIN_COMPILAR:-}" ] || npx next build | tail -3
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
node pruebas/voz/puente.mjs >/tmp/fondo-puente.txt 2>&1 &
NODE_OPTIONS="--import $PWD/pruebas/recordatorio-fondo/resend.mjs" node node_modules/next/dist/bin/next start -p 3100 >/tmp/fondo-app.txt 2>&1 &
curl -s --retry 30 --retry-delay 1 --retry-connrefused -o /dev/null http://localhost:3100/login
node pruebas/recordatorio-fondo/probar.mjs
