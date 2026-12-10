-- La caseta consulta qué unidades están bloqueadas (sin pases ni paquetería). Solo devuelve el número de casa: sin saldos ni motivo.
create or replace function public.unidades_bloqueadas_caseta(p_condominio uuid)
returns setof text
language plpgsql
stable security definer
set search_path to ''
as $$
begin
  if not (select private.tiene_rol(p_condominio, array['vigilante','administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  return query
  select u.numero
  from public.unidades u cross join lateral private.bloqueo_unidad(p_condominio, u.numero) b
  where u.condominio_id = p_condominio and (b.por_morosidad or b.por_fondo)
  order by (case when u.numero ~ '^[0-9]+$' then u.numero::int end), u.numero;
end $$;

revoke all on function public.unidades_bloqueadas_caseta(uuid) from public, anon;
grant execute on function public.unidades_bloqueadas_caseta(uuid) to authenticated, service_role;
