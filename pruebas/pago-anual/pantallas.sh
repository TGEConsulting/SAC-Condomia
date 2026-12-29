#!/usr/bin/env bash
# Pantallas del pago anual sobre la aplicación compilada, con datos inventados. Requiere PostgreSQL (PGHOST, PGPORT, PGUSER) y «npm ci».
set -euo pipefail
cd "$(dirname "$0")/../.."
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=anonima SUPABASE_SERVICE_ROLE_KEY=servicio PGDATABASE=prueba_anual
bash pruebas/pago-anual/preparar.sh | tail -1
psql -qXAt -v ON_ERROR_STOP=1 -f pruebas/pago-anual/pantallas.sql >/dev/null
[ -n "${SIN_COMPILAR:-}" ] || npx next build | tail -3
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
node pruebas/voz/puente.mjs >/tmp/anual-puente.txt 2>&1 &
node node_modules/next/dist/bin/next start -p 3100 >/tmp/anual-app.txt 2>&1 &
curl -s --retry 30 --retry-delay 1 --retry-connrefused -o /dev/null http://localhost:3100/login
node pruebas/pago-anual/pantallas.mjs
