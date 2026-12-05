-- PASO 1 (antes de la vista previa). Aditivo: no cambia nada de lo que hoy funciona en producción.
-- Presidente = administrador con marca; comité = residente con marca.
alter table public.inscripciones
  add column if not exists presidente boolean not null default false,
  add column if not exists comite boolean not null default false;

alter table public.inscripciones
  drop constraint if exists inscripciones_presidente_es_admin,
  drop constraint if exists inscripciones_comite_es_residente;
alter table public.inscripciones
  add constraint inscripciones_presidente_es_admin check (not presidente or rol = 'administrador'),
  add constraint inscripciones_comite_es_residente check (not comite or rol = 'residente');

create or replace function private.es_presidente(cid uuid)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.inscripciones
    where user_id = (select auth.uid()) and condominio_id = cid
      and estado = 'activo' and rol = 'administrador' and presidente)
$$;

-- Un residente marcado como comité cuenta como comité en los permisos de lectura (finanzas, morosidad, etc.).
create or replace function private.tiene_rol(cid uuid, roles public.rol_tge[])
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.inscripciones
    where user_id = (select auth.uid()) and condominio_id = cid and estado = 'activo'
      and (rol = any(roles) or (comite and rol = 'residente' and 'comite'::public.rol_tge = any(roles))))
$$;

-- Solo el superadministrador (o la consola de la base) nombra o quita al Presidente.
create or replace function private.inscripciones_proteger()
 returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  if (select auth.uid()) is not null and not (select private.es_superadmin()) then
    if (tg_op = 'INSERT' and new.presidente) or (tg_op = 'UPDATE' and new.presidente is distinct from old.presidente) then
      raise exception 'Solo el superadministrador puede nombrar al Presidente';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists inscripciones_proteger on public.inscripciones;
create trigger inscripciones_proteger before insert or update on public.inscripciones
  for each row execute function private.inscripciones_proteger();

-- Transición: aprueban el comité (como hasta hoy) y el Presidente. El paso 2 lo deja solo en el Presidente.
drop policy if exists gastos_upd on public.gastos;
create policy gastos_upd on public.gastos for update
  using ((select private.tiene_rol(condominio_id, array['comite'::public.rol_tge])) or (select private.es_presidente(condominio_id)))
  with check ((select private.tiene_rol(condominio_id, array['comite'::public.rol_tge])) or (select private.es_presidente(condominio_id)));

-- Aviso al Presidente cuando la administración registra un gasto por aprobar.
create or replace function private.gastos_avisar_presidente()
 returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  if new.estado = 'pendiente' then
    insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url)
    select distinct i.user_id, new.condominio_id, 'Gasto por aprobar', left(new.concepto, 110), '/admin/gastos'
    from public.inscripciones i
    where i.condominio_id = new.condominio_id and i.rol = 'administrador' and i.presidente and i.estado = 'activo'
      and i.user_id is distinct from (select auth.uid());
  end if;
  return null;
exception when others then return null;
end $$;

drop trigger if exists gastos_avisar_presidente on public.gastos;
create trigger gastos_avisar_presidente after insert on public.gastos
  for each row execute function private.gastos_avisar_presidente();

-- Los avisos «al comité» también llegan a los residentes marcados como comité.
create or replace function private.avisar_roles(p_cond uuid, p_roles text[], p_titulo text, p_cuerpo text, p_url text)
 returns void language sql security definer set search_path to ''
as $$
  insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url)
  select distinct i.user_id, p_cond, p_titulo, p_cuerpo, p_url from public.inscripciones i
  where i.condominio_id = p_cond and (i.rol::text = any (p_roles) or (i.comite and 'comite' = any (p_roles)))
    and i.estado = 'activo' and i.user_id is distinct from (select auth.uid())
$$;

create or replace function private.sos_notificar()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare u uuid;
begin
  for u in select distinct user_id from public.inscripciones
    where condominio_id = new.condominio_id and (rol in ('administrador','comite') or comite) and estado = 'activo'
  loop
    perform private.notificar_usuario(u, new.condominio_id, 'ALERTA SOS en vigilancia',
      coalesce(nullif(new.motivo, ''), 'El vigilante emitió una alerta SOS') || ' · revisa de inmediato', '/admin');
  end loop;
  return new;
end $$;

-- hyperactivo7@gmail.com: Presidente en sus dos condominios y comité en su unidad 53 de Bosque de Ahuehuetes.
update public.inscripciones set presidente = true
  where id in ('19e696e3-d4e3-4d13-a1f0-bf92380e6a65', '9b1d3046-1414-4a2f-9eb9-10b0c983c8b5') and rol = 'administrador';
update public.inscripciones set comite = true
  where id = '531acb32-8548-42fb-b379-d7a1e18354bc' and rol = 'residente';
