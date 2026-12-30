-- Entrar con huella (diciembre 2026): cuándo dejan de servir las llaves del celular.
-- Supabase Auth guarda la parte pública de cada llave en auth.webauthn_credentials. No las quita al cambiar la contraseña, y no sabe de
-- los accesos de Condomia. Aquí se quitan solas:
--   1) al cambiar la contraseña: quien la cambia porque alguien más entró, deja fuera también las llaves de esa otra persona;
--   2) al quedarse sin accesos activos;
--   3) al ser vigilante: el celular de la caseta lo usan varias personas.
-- Las 2 y 3 no aplican al superadministrador.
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
exception when undefined_table then
  -- Si Supabase cambia de lugar sus llaves, la contraseña se tiene que poder cambiar.
  raise warning 'huella: no existe auth.webauthn_credentials';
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
exception when undefined_table then
  raise warning 'huella: no existe auth.webauthn_credentials';
  return null;
end $$;

revoke all on function private.huella_quitar_por_contrasena() from public, anon, authenticated;
revoke all on function private.huella_quitar_por_acceso() from public, anon, authenticated;

drop trigger if exists huella_quitar_por_contrasena on auth.users;
create trigger huella_quitar_por_contrasena
  after update of encrypted_password on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password)
  execute function private.huella_quitar_por_contrasena();

drop trigger if exists huella_quitar_por_acceso on public.inscripciones;
create trigger huella_quitar_por_acceso
  after insert or delete or update of estado, rol, user_id on public.inscripciones
  for each row execute function private.huella_quitar_por_acceso();

reset lock_timeout;

-- Para deshacerla (las llaves activadas siguen sirviendo hasta que la persona las quite o se apague la entrada con huella en Supabase):
--   drop trigger if exists huella_quitar_por_contrasena on auth.users;
--   drop trigger if exists huella_quitar_por_acceso on public.inscripciones;
--   drop function if exists private.huella_quitar_por_contrasena();
--   drop function if exists private.huella_quitar_por_acceso();
