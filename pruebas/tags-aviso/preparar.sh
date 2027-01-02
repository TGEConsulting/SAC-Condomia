#!/usr/bin/env bash
# Tags en el aviso de pago: crea la base prueba_tags desde cero, con datos inventados, y corre las reglas.
# Usa PGHOST, PGPORT, PGUSER y PGPASSWORD (Postgres 16 o posterior, nunca producción).
set -euo pipefail
cd "$(dirname "$0")"
corre() { psql -qX -d prueba_tags -v ON_ERROR_STOP=1 "$@"; }
psql -qX -d postgres -c 'drop database if exists prueba_tags' -c 'create database prueba_tags' 2>/dev/null
mig=../../supabase/migrations
corre -f ../pago-anual/base.sql >/dev/null
corre -1 -f "$mig/pago_anual.sql" >/dev/null 2>&1
corre -f produccion.sql >/dev/null
corre -1 -f "$mig/avisos_pago_varias_cuotas.sql" >/dev/null 2>&1
corre -1 -f "$mig/estado_cuenta_banco_tipo.sql" >/dev/null 2>/tmp/tags-banco.txt || { cat /tmp/tags-banco.txt; exit 1; }
sed -n '/^create or replace function private.convenio_calculo/,/^\$\$;/p' "$mig/convenios_pago.sql" | corre >/dev/null
# Dos veces: volver a aplicarla no cambia nada
for _ in 1 2; do corre -1 -f "$mig/avisos_pago_tags.sql" >/dev/null 2>/tmp/tags-mig.txt || { cat /tmp/tags-mig.txt; exit 1; }; done
corre -At -f reglas.sql 2>&1 | grep . | tee /tmp/tags.txt
if grep -qE 'FALLA|ERROR' /tmp/tags.txt; then exit 1; fi
echo "$(grep -c '^ok' /tmp/tags.txt) reglas pasan"
