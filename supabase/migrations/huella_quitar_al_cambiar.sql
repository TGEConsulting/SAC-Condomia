-- Entrar con huella (diciembre 2026): cuándo dejan de servir las llaves del celular.
-- Supabase Auth guarda la parte pública de cada llave en auth.webauthn_credentials. No las quita al cambiar la contraseña, y no sabe de
-- los accesos de Condomia. Aquí se quitan solas:
--   1) al cambiar la contraseña: quien la cambia porque alguien más entró, deja fuera también las llaves de esa otra persona;
--   2) al quedarse sin accesos activos;
--   3) al ser vigilante: el celular de la caseta lo usan varias personas.
-- Las 2 y 3 no aplican al superadministrador.
-- Y no deja crear una llave sin haber entrado hace poco, ni a quien no se le ofrece: la página pide la contraseña, pero Supabase no.
-- Quien pierde su llave entra con su contraseña y la vuelve a activar. No crea tablas ni cambia datos al aplicarse.
-- Para deshacerla, al final del archivo.

-- Si auth.users o inscripciones están ocupadas, falla en 5 s en lugar de dejar en espera los inicios de sesión.
set lock_timeout = '5s';

create or replace function private.huella_quitar_por_contrasena()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  delete from auth.webauthn_credentials where user_id = new.id;
  return null;
exception when undefined_table or undefined_column or insufficient_privilege then
  -- Si Supabase cambia su tabla, la contraseña se tiene que poder cambiar. La página de cambio también las quita por su cuenta.
  raise warning 'huella: no se pudieron quitar las llaves: %', sqlerrm;
  return null;
end $$;

create or replace function private.huella_quitar_por_acceso()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  persona uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
begin
  -- El superadministrador entra a todos los roles para probarlos, también al de vigilante, y nunca es la cuenta de una caseta.
  if exists (select 1 from public.perfiles p where p.id = persona and p.es_superadmin) then return null; end if;
  if exists (select 1 from public.inscripciones i where i.user_id = persona and i.estado = 'activo' and i.rol = 'vigilante')
     or not exists (select 1 from public.inscripciones i where i.user_id = persona and i.estado = 'activo') then
    delete from auth.webauthn_credentials where user_id = persona;
  end if;
  return null;
exception when undefined_table or undefined_column or insufficient_privilege then
  raise warning 'huella: no se pudieron quitar las llaves: %', sqlerrm;
  return null;
end $$;

revoke all on function private.huella_quitar_por_contrasena() from public, anon, authenticated;
revoke all on function private.huella_quitar_por_acceso() from public, anon, authenticated;

-- Una sesión abierta que alguien encuentre no basta para dejar su huella: hay que haber entrado en los últimos 10 minutos.
create or replace function private.huella_revisar_alta()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not exists (select 1 from auth.users u where u.id = new.user_id and u.last_sign_in_at > now() - interval '10 minutes') then
    raise exception 'huella: hay que volver a escribir la contraseña';
  end if;
  if not exists (select 1 from public.perfiles p where p.id = new.user_id and p.es_superadmin)
     and (exists (select 1 from public.inscripciones i where i.user_id = new.user_id and i.estado = 'activo' and i.rol = 'vigilante')
          or not exists (select 1 from public.inscripciones i where i.user_id = new.user_id and i.estado = 'activo')) then
    raise exception 'huella: esta cuenta entra con contraseña';
  end if;
  return new;
end $$;
revoke all on function private.huella_revisar_alta() from public, anon, authenticated;

drop trigger if exists huella_quitar_por_contrasena on auth.users;
create trigger huella_quitar_por_contrasena
  after update of encrypted_password on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password)
  execute function private.huella_quitar_por_contrasena();

drop trigger if exists huella_quitar_por_acceso on public.inscripciones;
create trigger huella_quitar_por_acceso
  after insert or delete or update of estado, rol, user_id on public.inscripciones
  for each row execute function private.huella_quitar_por_acceso();

drop trigger if exists huella_revisar_alta on auth.webauthn_credentials;
create trigger huella_revisar_alta
  before insert on auth.webauthn_credentials
  for each row execute function private.huella_revisar_alta();

reset lock_timeout;

-- Para deshacerla (las llaves activadas siguen sirviendo hasta que la persona las quite o se apague la entrada con huella en Supabase):
--   drop trigger if exists huella_quitar_por_contrasena on auth.users;
--   drop trigger if exists huella_quitar_por_acceso on public.inscripciones;
--   drop trigger if exists huella_revisar_alta on auth.webauthn_credentials;
--   drop function if exists private.huella_revisar_alta();
--   drop function if exists private.huella_quitar_por_contrasena();
--   drop function if exists private.huella_quitar_por_acceso();
