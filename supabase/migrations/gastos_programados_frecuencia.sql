-- Programa de gastos: además de mensuales, hay gastos bimestrales (CFE), trimestrales, semestrales o anuales.
-- cada_meses: cada cuántos meses se paga (1 = mensual). mes_inicio: primer mes en que se paga (día 1);
-- con él se calcula en qué meses toca. Si es null, el gasto toca todos los meses (solo válido con cada_meses = 1).
alter table public.gastos_programados
  add column if not exists cada_meses smallint not null default 1,
  add column if not exists mes_inicio date;

alter table public.gastos_programados
  drop constraint if exists gastos_programados_cada_meses_chk,
  add constraint gastos_programados_cada_meses_chk check (cada_meses in (1, 2, 3, 4, 6, 12)),
  drop constraint if exists gastos_programados_mes_inicio_chk,
  add constraint gastos_programados_mes_inicio_chk check (
    (mes_inicio is null or extract(day from mes_inicio) = 1) and (cada_meses = 1 or mes_inicio is not null)
  );
