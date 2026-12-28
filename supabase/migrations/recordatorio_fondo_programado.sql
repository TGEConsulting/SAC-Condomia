-- Recordatorio del fondo de reserva programado: sale solo, una vez, a las casas que lo deben ese día.
-- Aditivo: una columna nula y una función nueva; no toca datos ni funciones existentes. Se puede aplicar dos veces.
-- Aplicar antes de publicar el código: la pantalla «Unidades bloqueadas» lee la columna.
-- Para deshacer (después de regresar el código): drop function public.fondo_por_recordar(uuid);
--   alter table public.cobranza_reglas drop column recordatorio_fondo_el;
set local lock_timeout = '5s';

alter table public.cobranza_reglas add column if not exists recordatorio_fondo_el date;
comment on column public.cobranza_reglas.recordatorio_fondo_el is
  'Día en que se envía solo el recordatorio del fondo de reserva a las casas que lo deben. Nulo: no hay envío programado.';

-- Casas que deben el fondo de reserva y toca avisar: sin convenio de fondo y sin aviso de ese concepto en los últimos 7 días.
-- Mismo cálculo que «Unidades bloqueadas» (private.bloqueo_unidad). Solo la usa el servidor en la tarea programada.
create or replace function public.fondo_por_recordar(p_condominio uuid)
 returns table(unidad text, saldo numeric, suspendida boolean, desde date)
 language sql stable security definer set search_path to ''
as $$
  select u.numero, b.saldo_fondo, b.por_fondo, b.fondo_desde
  from public.unidades u cross join lateral private.bloqueo_unidad(p_condominio, u.numero) b
  where u.condominio_id = p_condominio and b.saldo_fondo > 0.009 and b.fondo_desde is not null and not b.convenio_fondo
    and not exists (
      select 1 from public.envios_recordatorio_fondo e
      where e.condominio_id = p_condominio and e.unidad = u.numero and 'fondo' = any(e.conceptos) and e.creado_en >= now() - interval '7 days')
  order by (case when u.numero ~ '^[0-9]+$' then u.numero::int end), u.numero;
$$;
revoke all on function public.fondo_por_recordar(uuid) from public, anon, authenticated;
grant execute on function public.fondo_por_recordar(uuid) to service_role;
