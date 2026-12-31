#!/usr/bin/env bash
# Crea la base prueba_asamblea desde cero, con datos inventados, y corre las reglas. Usa PGHOST, PGPORT, PGUSER (nunca producción).
set -euo pipefail
cd "$(dirname "$0")"
corre() { psql -qX -d prueba_asamblea -v ON_ERROR_STOP=1 "$@"; }
psql -qX -d postgres -c 'drop database if exists prueba_asamblea' -c 'create database prueba_asamblea' 2>/dev/null
sin_roles=$(psql -qXAt -d postgres -c "select 1 from pg_roles where rolname = 'service_role'")
sed "${sin_roles:+s/^create role .*//}" ../voz/base.sql | corre >/dev/null
for m in interfon_caseta interfon_reglas_casa interfon_voz interfon_reglas_pasar celulares_app celulares_app_cifrado celulares_app_olvidar interfon_sin_llamar_adeudo interfon_casa_llama interfon_casa_llama_cancelada; do corre -1 -f "../../supabase/migrations/$m.sql" >/dev/null 2>&1; done
corre -f base.sql >/dev/null
M=../../supabase/migrations/asamblea_video.sql
foto() { pg_dump -s -d prueba_asamblea | grep -v '^\\'; }
foto >/tmp/asamblea-antes.sql
corre -1 -f "$M"
# Deshacer con los pasos del encabezado deja la base igual que antes, y se puede volver a aplicar.
{ sed -n '/para deshacer:$/,$p' "$M" | tail -n +2 | sed 's/^-- \{0,1\}//'; echo 'drop function public.asamblea_video_entrar(uuid, text); alter table public.asambleas drop column video, drop column video_abierta_en; alter table public.asamblea_asistencia drop column conectada_en;'; } | corre -1
foto >/tmp/asamblea-despues.sql
diff /tmp/asamblea-antes.sql /tmp/asamblea-despues.sql >/tmp/asamblea-dif.txt && echo 'ok   deshacer deja la estructura igual' || { echo 'FALLA deshacer'; head -40 /tmp/asamblea-dif.txt; }
corre -1 -f "$M"
corre -f datos.sql
corre -f reglas.sql 2>&1 | sed -E 's/^psql:[^ ]+ NOTICE: +//' | grep -E '^ok|FALLA|ERROR' | tee /tmp/asamblea-reglas.txt
! grep -qE 'FALLA|ERROR' /tmp/asamblea-reglas.txt && [ "$(grep -c '^ok' /tmp/asamblea-reglas.txt)" -eq 20 ]
