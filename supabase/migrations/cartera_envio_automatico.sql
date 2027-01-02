-- Envío automático de la recuperación de cartera (día 2 de cada mes) y de su reporte anual (2 de enero).
alter table public.reportes_config
  add column if not exists cartera_mes_enviado date,
  add column if not exists cartera_anio_enviado integer;
comment on column public.reportes_config.cartera_mes_enviado is 'Último mes cuya recuperación de cartera se envió por correo (primer día del mes)';
comment on column public.reportes_config.cartera_anio_enviado is 'Último año cuya recuperación de cartera se envió por correo';

-- El envío corre sin sesión, y unidades_bloqueadas y convenios_lista piden un administrador. Solo la llave de servicio puede usar esta.
create or replace function public.cartera_convenios_servicio(p_condominio uuid)
 returns jsonb language sql stable security definer set search_path to ''
as $function$
  select jsonb_build_object(
    'registrados', coalesce((select jsonb_agg(private.convenio_json(c.id) - 'firma' - 'texto' order by c.creado_en desc) from public.convenios_pago c where c.condominio_id = p_condominio), '[]'::jsonb),
    'marcadas', coalesce((select jsonb_agg(u.numero) from public.unidades u cross join lateral private.bloqueo_unidad(p_condominio, u.numero) b
      where u.condominio_id = p_condominio and (b.moroso or b.fondo_desde is not null) and (b.convenio or b.convenio_fondo)), '[]'::jsonb))
$function$;
revoke all on function public.cartera_convenios_servicio(uuid) from public, anon, authenticated;
grant execute on function public.cartera_convenios_servicio(uuid) to service_role;
