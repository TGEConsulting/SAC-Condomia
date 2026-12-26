-- El Presidente escribe por qué rechaza un gasto y la administración lo lee en la lista de Gastos.
-- Aplicar ANTES de publicar el código que lo usa (al rechazar se guarda el motivo en esta columna).
-- Columna opcional, sin valor por defecto: no reescribe la tabla ni cambia los gastos ya rechazados (se quedan sin motivo).
-- La versión anterior de la aplicación sigue funcionando con la columna puesta.
-- La escribe solo el Presidente (política gastos_upd) y la leen quienes ya pueden leer el gasto.
-- Para deshacer (se pierden los motivos escritos): alter table public.gastos drop column if exists motivo_rechazo;

set lock_timeout = '5s';

alter table public.gastos
  add column if not exists motivo_rechazo text
  constraint gastos_motivo_rechazo_largo check (char_length(motivo_rechazo) <= 300);

comment on column public.gastos.motivo_rechazo is 'Por qué el Presidente rechazó el gasto; lo lee la administración.';

reset lock_timeout;
