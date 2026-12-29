#!/usr/bin/env bash
# Pago anual con descuento: crea la base prueba_anual desde cero, con datos inventados, y corre las reglas.
# Usa PGHOST, PGPORT, PGUSER y PGPASSWORD (Postgres 16 o posterior, nunca producción).
set -euo pipefail
cd "$(dirname "$0")"
corre() { psql -qX -d prueba_anual -v ON_ERROR_STOP=1 "$@"; }
psql -qX -d postgres -c 'drop database if exists prueba_anual' -c 'create database prueba_anual' 2>/dev/null
corre -f base.sql >/dev/null
# Dos veces: volver a aplicarla no cambia nada
for _ in 1 2; do corre -1 -f ../../supabase/migrations/pago_anual.sql >/dev/null 2>/tmp/anual-mig.txt || { cat /tmp/anual-mig.txt; exit 1; }; done
corre -At -f reglas.sql 2>&1 | grep . | tee /tmp/anual.txt
if grep -qE 'FALLA|ERROR' /tmp/anual.txt; then exit 1; fi
echo "$(grep -c '^ok' /tmp/anual.txt) reglas pasan"
