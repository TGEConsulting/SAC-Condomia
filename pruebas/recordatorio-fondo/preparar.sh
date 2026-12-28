#!/usr/bin/env bash
# Crea la base prueba_fondo desde cero, con datos inventados. Usa PGHOST, PGPORT, PGUSER y PGPASSWORD.
set -euo pipefail
cd "$(dirname "$0")"
export PGDATABASE=postgres
psql -qX -v ON_ERROR_STOP=1 -c 'drop database if exists prueba_fondo' -c 'create database prueba_fondo'
psql -qXAtc "select 1 from pg_roles where rolname = 'service_role'" | grep -q 1 && sin_roles=1
export PGDATABASE=prueba_fondo
sed "${sin_roles:+s/^create role .*//}" ../voz/base.sql | psql -qX -v ON_ERROR_STOP=1 >/dev/null
psql -qX -c 'drop function private.bloqueo_unidad(uuid, text) cascade' 2>/dev/null
psql -qX -v ON_ERROR_STOP=1 -f ../convenios/base.sql >/dev/null
psql -qX -1 -v ON_ERROR_STOP=1 -f ../../supabase/migrations/convenios_pago.sql >/dev/null 2>&1
psql -qX -v ON_ERROR_STOP=1 -f base.sql >/dev/null
# Se puede aplicar dos veces
for _ in 1 2; do psql -qX -1 -v ON_ERROR_STOP=1 -f ../../supabase/migrations/recordatorio_fondo_programado.sql 2>/dev/null; done
psql -qX -v ON_ERROR_STOP=1 -f datos.sql >/dev/null
