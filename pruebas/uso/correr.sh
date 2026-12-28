#!/usr/bin/env bash
# Estadísticas de uso: reglas, quién puede verlas y (si hay Chrome y playwright-core) qué sale del navegador. Todo con datos inventados.
set -euo pipefail
cd "$(dirname "$0")/../.."
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=prueba
node --import ./pruebas/uso/alias.mjs pruebas/uso/reglas.mjs
npx next build >/dev/null
node pruebas/uso/roles.mjs
if node -e 'require.resolve("playwright-core")' 2>/dev/null; then node pruebas/uso/navegador.mjs; else echo "Sin playwright-core: no se probó el navegador."; fi
