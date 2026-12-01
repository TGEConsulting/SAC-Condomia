-- El residente puede cancelar directamente su apartado (aún sin aprobar).
-- Las reservaciones aprobadas siguen requiriendo solicitud: las cancela el administrador.

create or replace function public.cancelar_apartado(p_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare r public.reservaciones;
begin
  update public.reservaciones v
     set estado = 'cancelada'
   where v.id = p_id
     and v.residente_id = (select auth.uid())
     and private.es_miembro(v.condominio_id)
     and v.estado = 'solicitada'
     and v.fecha >= (now() at time zone 'America/Mexico_City')::date
  returning v.* into r;
  if not found then
    raise exception 'Este apartado ya no se puede cancelar. Si ya fue aprobado, solicita la cancelación.' using errcode = 'P0001';
  end if;
  perform private.avisar_roles(r.condominio_id, array['administrador'], 'Apartado cancelado por el residente',
    r.area || ' · ' || r.fecha::text || ' · unidad ' || coalesce(r.unidad, '?'), '/admin/reservaciones');
end $$;

revoke all on function public.cancelar_apartado(uuid) from public, anon;
grant execute on function public.cancelar_apartado(uuid) to authenticated;
