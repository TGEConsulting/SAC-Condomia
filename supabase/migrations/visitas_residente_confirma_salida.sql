-- A las 5 horas de una entrada sin salida, la aplicación le pregunta al residente si su visita ya se fue.
-- El residente no puede leer las visitas que registró la caseta (la política solo le muestra sus propios pases),
-- así que la consulta y la confirmación pasan por dos funciones que comprueban que la visita sea de su unidad.

alter table public.visitas add column if not exists salida_por_residente boolean not null default false;

create or replace function public.visitas_por_confirmar_salida(p_condominio uuid)
 returns table (id uuid, visitante text, unidad text, ingreso_en timestamptz)
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select v.id, v.visitante, v.unidad, v.ingreso_en
  from public.visitas v
  where v.condominio_id = p_condominio
    and v.estado = 'ingreso'
    and v.salida_en is null
    and v.ingreso_en < now() - interval '5 hours'
    and v.ingreso_en >= now() - interval '14 days'
    and exists (
      select 1 from public.inscripciones i
      where i.user_id = (select auth.uid()) and i.condominio_id = v.condominio_id
        and i.rol = 'residente' and i.estado = 'activo' and i.unidad = v.unidad
    )
  order by v.ingreso_en
  limit 5
$function$;

create or replace function public.residente_confirma_salida(p_visita uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v public.visitas;
begin
  select * into v from public.visitas where id = p_visita for update;
  if not found then raise exception 'Visita no encontrada'; end if;
  if v.unidad is null or not (select private.es_residente_de_unidad(v.condominio_id, v.unidad)) then raise exception 'Sin permiso'; end if;
  if v.estado <> 'ingreso' or v.salida_en is not null then return; end if; -- ya la cerró la caseta u otro residente de la unidad
  update public.visitas set salida_en = now(), salida_por_residente = true where id = p_visita;
end $function$;

revoke all on function public.visitas_por_confirmar_salida(uuid) from public, anon;
revoke all on function public.residente_confirma_salida(uuid) from public, anon;
grant execute on function public.visitas_por_confirmar_salida(uuid) to authenticated;
grant execute on function public.residente_confirma_salida(uuid) to authenticated;
