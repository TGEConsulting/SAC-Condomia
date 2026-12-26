-- El Presidente escribe por qué rechaza un gasto y la administración lo lee en la lista de Gastos.
-- Aplicar ANTES de publicar el código que lo usa (al rechazar se guarda el motivo en esta columna).
-- Columna opcional, sin valor por defecto: no reescribe la tabla ni cambia los gastos ya rechazados (se quedan sin motivo).
-- La escribe solo el Presidente (política gastos_upd) y la leen quienes ya pueden leer el gasto.
-- Para deshacer: alter table public.gastos drop column if exists motivo_rechazo;

set lock_timeout = '5s';

alter table public.gastos add column if not exists motivo_rechazo text;

-- NOT VALID evita recorrer la tabla con el candado puesto; VALIDATE la revisa sin detener lecturas ni escrituras.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'gastos_motivo_rechazo_largo' and conrelid = 'public.gastos'::regclass) then
    alter table public.gastos add constraint gastos_motivo_rechazo_largo
      check (motivo_rechazo is null or char_length(motivo_rechazo) <= 300) not valid;
  end if;
end $$;
alter table public.gastos validate constraint gastos_motivo_rechazo_largo;

comment on column public.gastos.motivo_rechazo is 'Por qué el Presidente rechazó el gasto; lo lee la administración.';

reset lock_timeout;
