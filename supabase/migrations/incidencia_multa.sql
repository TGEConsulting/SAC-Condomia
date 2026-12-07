-- Aditivo: la multa que nace de una incidencia es una cuota extraordinaria que recuerda de qué incidencia salió.
alter table public.cuotas
  add column if not exists incidencia_id uuid references public.incidencias(id) on delete set null;
create index if not exists cuotas_incidencia_idx on public.cuotas (incidencia_id) where incidencia_id is not null;
