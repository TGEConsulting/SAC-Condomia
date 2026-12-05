-- La bitácora de cambios queda solo para la administración (y el superadministrador): el contador ya no la lee.
drop policy if exists auditoria_sel on public.auditoria;
create policy auditoria_sel on public.auditoria for select
  using ((select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge])) or (select private.es_superadmin()));

-- Nombres de quienes capturaron y resolvieron gastos del condominio, para que el contador vea quién aprobó.
create or replace function public.gastos_personas(p_condominio uuid)
 returns table(id uuid, nombre text)
 language plpgsql stable security definer set search_path to ''
as $$
begin
  if not ((select private.tiene_rol(p_condominio, array['administrador','contador']::public.rol_tge[])) or (select private.es_superadmin())) then
    raise exception 'Sin permiso';
  end if;
  return query
  select p.id, p.nombre from public.perfiles p
  where p.id in (
    select g.resuelto_por from public.gastos g where g.condominio_id = p_condominio and g.resuelto_por is not null
    union
    select g.solicitado_por from public.gastos g where g.condominio_id = p_condominio and g.solicitado_por is not null);
end $$;

revoke all on function public.gastos_personas(uuid) from public, anon;
grant execute on function public.gastos_personas(uuid) to authenticated;
