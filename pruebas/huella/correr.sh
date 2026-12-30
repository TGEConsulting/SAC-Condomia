#!/usr/bin/env bash
# Entrar con huella, de punta a punta: Supabase Auth de verdad (su imagen de Docker), Chrome con un lector de huella simulado y datos
# inventados. Requiere PostgreSQL (PGHOST, PGPORT, PGUSER=postgres sin contraseña por 127.0.0.1), Docker, «npm ci», playwright-core y CHROMIUM=<ruta>.
set -euo pipefail
cd "$(dirname "$0")/../.."
export PGDATABASE=prueba_huella PUENTE_PUERTO=54322
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=anonima SUPABASE_SERVICE_ROLE_KEY=servicio
firma=$(node -p 'Buffer.from(require("./public/.well-known/assetlinks.json")[0].target.sha256_cert_fingerprints[0].replace(/:/g,""),"hex").toString("base64url")')
sql=src/lib/huella.ts; antes=$(mktemp); cp $sql "$antes"
trap 'cp "$antes" $sql; kill $(jobs -p) 2>/dev/null || true; docker rm -f huella-auth >/dev/null 2>&1 || true' EXIT
docker rm -f huella-auth >/dev/null 2>&1 || true
PGDATABASE=postgres psql -qX -v ON_ERROR_STOP=1 -c 'drop database if exists prueba_huella with (force)' -c 'create database prueba_huella'
psql -qX -v ON_ERROR_STOP=1 -c "do \$\$ declare r text; begin foreach r in array array['anon','authenticated','service_role','supabase_auth_admin'] loop if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I', r); end if; end loop; end \$\$" \
  -c 'alter role supabase_auth_admin login; alter role supabase_auth_admin set search_path = auth; alter role service_role bypassrls; create schema auth authorization supabase_auth_admin; grant create on database prueba_huella to supabase_auth_admin'
docker run -d --name huella-auth --network host -e GOTRUE_API_HOST=127.0.0.1 -e PORT=9999 -e API_EXTERNAL_URL=http://localhost:54321/auth/v1 -e GOTRUE_SITE_URL=http://localhost:3100 \
  -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin@127.0.0.1:${PGPORT:-5432}/prueba_huella" -e GOTRUE_JWT_SECRET=secreto-inventado-de-mas-de-32-caracteres -e GOTRUE_JWT_AUD=authenticated \
  -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_EXP=3600 -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true -e GOTRUE_PASSKEY_ENABLED=true \
  -e GOTRUE_WEBAUTHN_RP_ID=localhost -e GOTRUE_WEBAUTHN_RP_DISPLAY_NAME=Condomia -e GOTRUE_WEBAUTHN_RP_ORIGINS="http://localhost:3100,android:apk-key-hash:$firma" "supabase/gotrue:${GOTRUE:-v2.201.0}" >/dev/null
curl -s --retry 30 --retry-delay 1 --retry-all-errors -fo /dev/null http://127.0.0.1:9999/health
psql -qX -v ON_ERROR_STOP=1 -f pruebas/huella/base.sql
for i in 1 2; do psql -qX -1 -v ON_ERROR_STOP=1 -f supabase/migrations/huella_quitar_al_cambiar.sql 2>/dev/null; done
psql -qXAt -v ON_ERROR_STOP=1 -f pruebas/huella/reglas.sql 2>/dev/null | grep . | tee /tmp/huella-sql.txt
! grep -q FALLA /tmp/huella-sql.txt && [ "$(grep -c '^ok' /tmp/huella-sql.txt)" -eq 15 ]
node pruebas/voz/puente.mjs >/tmp/huella-puente.txt 2>&1 &
node pruebas/huella/intermedio.mjs &
sleep 1
FIRMA=$firma node pruebas/huella/app-android.mjs
for para in ${ETAPAS:-prueba todos}; do
  sed -i "s/^export const PARA: .*/export const PARA: \"prueba\" | \"todos\" = \"$para\";/" $sql
  [ -n "${SIN_COMPILAR:-}" ] || npx next build >/tmp/huella-build.txt 2>&1 || { tail -30 /tmp/huella-build.txt; exit 1; }
  node node_modules/next/dist/bin/next start -p 3100 >/tmp/huella-app.txt 2>&1 & app=$!
  curl -s --retry 30 --retry-delay 1 --retry-connrefused -o /dev/null http://localhost:3100/login
  PARA=$para node pruebas/huella/navegador.mjs
  kill $app; wait $app 2>/dev/null || true
done
