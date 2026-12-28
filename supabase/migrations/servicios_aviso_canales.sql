-- Programa: cada servicio o evento elige cómo se avisa a los residentes (aplicación y/o correo)
-- y puede llevar un mensaje propio. avisar_residentes sigue siendo «se avisa por algún medio».
alter table public.servicios_programados
  add column if not exists aviso_app boolean not null default true,
  add column if not exists aviso_correo boolean not null default false,
  add column if not exists aviso_mensaje text;

alter table public.servicios_programados
  drop constraint if exists servicios_programados_aviso_mensaje_largo,
  add constraint servicios_programados_aviso_mensaje_largo check (aviso_mensaje is null or char_length(aviso_mensaje) <= 300);
