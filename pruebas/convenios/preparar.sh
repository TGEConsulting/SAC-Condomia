#!/usr/bin/env bash
# Crea la base prueba_convenios desde cero, con datos inventados, y corre las reglas. Usa PGHOST, PGPORT, PGUSER y PGPASSWORD.
set -euo pipefail
cd "$(dirname "$0")"
export PGDATABASE=postgres
psql -qX -v ON_ERROR_STOP=1 -c 'drop database if exists prueba_convenios' -c 'create database prueba_convenios'
psql -qXAtc "select 1 from pg_roles where rolname = 'service_role'" | grep -q 1 && sin_roles=1
export PGDATABASE=prueba_convenios
sed "${sin_roles:+s/^create role .*//}" ../voz/base.sql | psql -qX -v ON_ERROR_STOP=1 >/dev/null
psql -qX -c 'drop function private.bloqueo_unidad(uuid, text) cascade' 2>/dev/null
psql -qX -v ON_ERROR_STOP=1 -f base.sql >/dev/null
psql -qX -1 -v ON_ERROR_STOP=1 -f ../../supabase/migrations/convenios_pago.sql >/dev/null
# Se puede aplicar dos veces sin dañar nada
psql -qX -1 -v ON_ERROR_STOP=1 -f ../../supabase/migrations/convenios_pago.sql >/dev/null 2>&1
# Copia para probar las llamadas de la caseta con el bloqueo real
psql -qX -d postgres -v ON_ERROR_STOP=1 -c 'drop database if exists prueba_convenios_interfon' -c 'create database prueba_convenios_interfon template prueba_convenios'
psql -qXAt -f convenios.sql 2>&1 | grep -E 'ok  |FALLA|ERROR' | tee /tmp/convenios.txt
! grep -qE 'FALLA|ERROR' /tmp/convenios.txt && [ "$(grep -c '^ok' /tmp/convenios.txt)" -eq 92 ]
export PGDATABASE=prueba_convenios_interfon
for m in interfon_caseta interfon_reglas_casa interfon_voz interfon_reglas_pasar interfon_sin_llamar_adeudo; do psql -qX -1 -v ON_ERROR_STOP=1 -f "../../supabase/migrations/$m.sql" >/dev/null; done
{ sed '/^-- 1\. Pedir/,$d' convenios.sql; cat interfon.sql; } | psql -qXAt 2>&1 | grep -E 'ok  |FALLA|ERROR' | tee /tmp/convenios-interfon.txt
! grep -qE 'FALLA|ERROR' /tmp/convenios-interfon.txt && [ "$(grep -c '^ok' /tmp/convenios-interfon.txt)" -eq 20 ]
