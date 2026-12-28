#!/usr/bin/env bash
# Lo que Google Play pide de Condomia: pedir que eliminen la cuenta, con y sin la app, y no vender dentro de la app.
# Requiere «npm ci», playwright-core y CHROMIUM=<ruta de Chrome>. Todo con datos inventados: no sale ningún correo.
set -euo pipefail
cd "$(dirname "$0")/../.."
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=prueba SUPABASE_SERVICE_ROLE_KEY=servicio
[ -n "${SIN_COMPILAR:-}" ] || npx next build >/dev/null
node pruebas/google-play/navegador.mjs
