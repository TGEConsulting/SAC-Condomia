#!/usr/bin/env bash
# Crea la base prueba_confirmar desde cero, con datos inventados, y corre las reglas. Usa PGHOST, PGPORT, PGUSER y PGPASSWORD.
set -euo pipefail
cd "$(dirname "$0")"
export PGDATABASE=postgres
psql -qX -v ON_ERROR_STOP=1 -c 'drop database if exists prueba_confirmar' -c 'create database prueba_confirmar'
psql -qXAtc "select 1 from pg_roles where rolname = 'service_role'" | grep -q 1 && sin_roles=1
export PGDATABASE=prueba_confirmar
sed "${sin_roles:+s/^create role .*//}" ../voz/base.sql | psql -qX -v ON_ERROR_STOP=1 >/dev/null
# Columnas y aviso de producción que la base de la voz no necesita.
psql -qX -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
alter table public.paquetes add column if not exists residente_id uuid, add column if not exists guia text, add column if not exists fecha_estimada date, add column if not exists llegada_en timestamptz,
  add column if not exists foto_url text, add column if not exists cierre_automatico boolean not null default false, add column if not exists origen text, add column if not exists interfon_regla_id uuid;
create table if not exists cron.job(jobid bigint, jobname text); create or replace function cron.unschedule(a bigint) returns boolean language sql as $$ select true $$;
create or replace function private.hoy_mx() returns date language sql stable set search_path to '' as $$ select (now() at time zone 'America/Mexico_City')::date $$;
SQL
psql -qX -1 -v ON_ERROR_STOP=1 -f ../../supabase/migrations/visitas_residente_confirma_salida.sql >/dev/null
psql -qX -1 -v ON_ERROR_STOP=1 -f ../../supabase/migrations/confirmar_con_residente.sql >/dev/null
psql -qX -v ON_ERROR_STOP=1 -c 'create trigger paquetes_avisar after insert or update on public.paquetes for each row execute function private.paquetes_avisar()'
psql -qXAt -f confirmar.sql | grep -E 'ok  |FALLA' | tee /tmp/confirmar.txt
! grep -q FALLA /tmp/confirmar.txt && [ "$(grep -c '^ok' /tmp/confirmar.txt)" -eq 37 ]
