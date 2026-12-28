#!/usr/bin/env bash
# Apartados de la Mesa Directiva: crea la base prueba_mesa desde cero, con datos inventados, y corre las reglas.
# Usa PGHOST, PGPORT, PGUSER y PGPASSWORD (Postgres 16 o posterior, nunca producción).
set -euo pipefail
cd "$(dirname "$0")"
corre() { psql -qX -d prueba_mesa -v ON_ERROR_STOP=1 "$@"; }
psql -qX -d postgres -c 'drop database if exists prueba_mesa' -c 'create database prueba_mesa' 2>/dev/null
sin_roles=$(psql -qXAt -d postgres -c "select 1 from pg_roles where rolname = 'service_role'")
sed "${sin_roles:+s/^create role .*//}" ../voz/base.sql | corre >/dev/null
corre -f base.sql >/dev/null
python3 funciones.py | corre >/dev/null
corre -f datos.sql >/dev/null 2>&1
# Los casos de los vecinos dan lo mismo antes y después de la migración
corre -At -f vecinos.sql > /tmp/mesa-antes.txt 2>&1
corre -1 -f ../../supabase/migrations/reservaciones_mesa_directiva.sql >/dev/null 2>&1
corre -1 -f ../../supabase/migrations/reservaciones_mesa_directiva.sql >/dev/null 2>&1
corre -At -f vecinos.sql > /tmp/mesa-despues.txt 2>&1
cat /tmp/mesa-despues.txt
cmp /tmp/mesa-antes.txt /tmp/mesa-despues.txt && echo 'ok   vecinos: igual antes y después de la migración'
corre -At -f reglas.sql 2>&1 | sed 's/^psql:[^ ]* //; s/^NOTICE:  //' | grep . | tee /tmp/mesa.txt
! grep -qE 'FALLA|ERROR' /tmp/mesa.txt
