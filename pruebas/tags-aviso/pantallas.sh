#!/usr/bin/env bash
# Tags en el aviso de pago sobre la aplicación compilada, en un navegador, con datos inventados.
# Requiere PostgreSQL (PGHOST, PGPORT, PGUSER), «npm ci» y NAVEGADOR: un módulo que exporta abrir() con un navegador de Playwright.
set -euo pipefail
cd "$(dirname "$0")/../.."
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=anonima SUPABASE_SERVICE_ROLE_KEY=servicio PGDATABASE=prueba_tags
bash pruebas/tags-aviso/preparar.sh | tail -1
psql -qXAt -v ON_ERROR_STOP=1 -f pruebas/tags-aviso/pantallas.sql >/dev/null
[ -n "${SIN_COMPILAR:-}" ] || npx next build | tail -3
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
PUENTE_PUERTO=54322 node pruebas/voz/puente.mjs >/tmp/tags-puente.txt 2>&1 &
node node_modules/next/dist/bin/next start -p 3100 >/tmp/tags-app.txt 2>&1 &
node pruebas/tags-aviso/pantallas.mjs
