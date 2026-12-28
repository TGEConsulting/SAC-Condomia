#!/usr/bin/env bash
# Crea la base de prueba desde cero, con datos inventados, y corre las reglas de la voz.
# Usa PGHOST, PGPORT, PGUSER y PGPASSWORD; la base siempre se llama prueba_voz.
set -euo pipefail
cd "$(dirname "$0")"
export PGDATABASE=postgres PGOPTIONS='-c client_min_messages=notice'
psql -qX -v ON_ERROR_STOP=1 -c 'drop database if exists prueba_voz' -c 'create database prueba_voz'
for r in anon authenticated service_role; do psql -qXAtc "select 1 from pg_roles where rolname = '$r'" | grep -q 1 && sin_roles=1; done
export PGDATABASE=prueba_voz
sed "${sin_roles:+s/^create role .*//}" base.sql | psql -qX -v ON_ERROR_STOP=1 >/dev/null
for m in interfon_caseta interfon_reglas_casa interfon_voz interfon_reglas_pasar celulares_app celulares_app_cifrado celulares_app_olvidar interfon_sin_llamar_adeudo interfon_casa_llama interfon_casa_llama_cancelada; do psql -qX -1 -v ON_ERROR_STOP=1 -f "../../supabase/migrations/$m.sql" >/dev/null; done
psql -qX -f voz.sql 2>&1 | grep -E 'ok  |FALLA|ERROR' | sed -E 's/^psql:voz.sql:[0-9]+: NOTICE: +//' | tee /tmp/voz-sql.txt
! grep -qE 'FALLA|ERROR' /tmp/voz-sql.txt && [ "$(grep -c '^ok' /tmp/voz-sql.txt)" -eq 27 ]
psql -qX -f reglas.sql 2>&1 | grep -E 'ok  |FALLA|ERROR' | sed -E 's/^psql:reglas.sql:[0-9]*: ?NOTICE: +//' | tee /tmp/reglas-sql.txt
! grep -qE 'FALLA|ERROR' /tmp/reglas-sql.txt && [ "$(grep -c '^ok' /tmp/reglas-sql.txt)" -eq 48 ]
psql -qX -f celulares.sql 2>&1 | grep -E 'ok  |FALLA|ERROR' | sed -E 's/^psql:celulares.sql:[0-9]*: ?NOTICE: +//' | tee /tmp/celulares-sql.txt
! grep -qE 'FALLA|ERROR' /tmp/celulares-sql.txt && [ "$(grep -c '^ok' /tmp/celulares-sql.txt)" -eq 21 ]
psql -qX -f casa-llama.sql 2>&1 | grep -E 'ok  |FALLA|ERROR' | sed -E 's/^psql:casa-llama.sql:[0-9]*: ?NOTICE: +//' | tee /tmp/casa-llama-sql.txt
! grep -qE 'FALLA|ERROR' /tmp/casa-llama-sql.txt && [ "$(grep -c '^ok' /tmp/casa-llama-sql.txt)" -eq 64 ]
