-- «Enterado» de la caseta: el vigilante confirma que vio una visita esperada, una entrega esperada o los mensajes
-- de una casa. Deja de mostrarse arriba de los botones del inicio y se avisa al residente que la registró o escribió.
alter table public.visitas add column if not exists enterado_en timestamptz, add column if not exists enterado_por uuid;
alter table public.paquetes add column if not exists enterado_en timestamptz, add column if not exists enterado_por uuid;

create or replace function public.vigilancia_enterado(p_tipo text, p_id uuid)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v record;
  n int := 0;
begin
  if p_tipo = 'visita' then
    select id, condominio_id, residente_id, visitante into v from public.visitas where id = p_id;
    if not found or not (select private.tiene_rol(v.condominio_id, array['vigilante']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
    update public.visitas set enterado_en = now(), enterado_por = (select auth.uid()) where id = p_id and enterado_en is null;
    get diagnostics n = row_count;
    if n > 0 and v.residente_id is not null then
      insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url)
      values (v.residente_id, v.condominio_id, 'Vigilancia está enterada de tu visita', coalesce(v.visitante, 'Tu visita') || ': la caseta ya tiene el aviso.', '/residente/visitas');
    end if;
  elsif p_tipo = 'paquete' then
    select id, condominio_id, residente_id, mensajeria into v from public.paquetes where id = p_id;
    if not found or not (select private.tiene_rol(v.condominio_id, array['vigilante']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
    update public.paquetes set enterado_en = now(), enterado_por = (select auth.uid()) where id = p_id and enterado_en is null;
    get diagnostics n = row_count;
    if n > 0 and v.residente_id is not null then
      insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url)
      values (v.residente_id, v.condominio_id, 'Vigilancia está enterada de tu entrega', coalesce(v.mensajeria, 'Tu entrega') || ': la caseta ya tiene el aviso.', '/residente/visitas');
    end if;
  elsif p_tipo = 'mensaje' then
    -- p_id es un mensaje de la casa: se marcan como leídos todos los de esa casa y se avisa a quien los escribió.
    select id, condominio_id, unidad into v from public.interfon_mensajes where id = p_id and de = 'casa';
    if not found or not (select private.tiene_rol(v.condominio_id, array['vigilante']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
    with leidos as (
      update public.interfon_mensajes set leido_en = now()
      where condominio_id = v.condominio_id and unidad = v.unidad and de = 'casa' and leido_en is null
      returning autor_id
    ), autores as (select distinct autor_id from leidos where autor_id is not null)
    insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url)
    select autor_id, v.condominio_id, 'Vigilancia leyó tu mensaje', 'La caseta está enterada de tu mensaje.', '/residente/interfon' from autores;
    get diagnostics n = row_count;
  else
    raise exception 'Tipo no válido';
  end if;
  return n;
end $$;
revoke all on function public.vigilancia_enterado(text, uuid) from public, anon;
grant execute on function public.vigilancia_enterado(text, uuid) to authenticated;
