-- App de Condomia para celular: recordar qué identificadores hay que borrar en Firebase.
--
-- Va después de celulares_app_cifrado.sql y ANTES de publicar el código que la usa. Al cerrar la sesión, la propia app borra su
-- identificador en Firebase. Esta lista es para cuando no puede (sin señal, app desinstalada) y para cuando se elimina la cuenta,
-- que pasa sin el celular a la mano: la tarea diaria de retención los borra en Firebase y después los quita de aquí.
-- Solo guarda el identificador al azar y cuándo se pidió: ni la cuenta, ni el modelo, ni las claves.
--
-- No cambia ninguna fila que ya exista. Para deshacer (con el código ya retirado; antes, vaciar la lista en Firebase):
--   volver a crear public.quitar_celular(text) como está en celulares_app.sql;
--   drop trigger celulares_app_olvidar on public.celulares_app;
--   drop function private.celular_por_olvidar();
--   drop table public.celulares_app_por_olvidar;

set lock_timeout = '5s';

create table public.celulares_app_por_olvidar (
  registro text primary key,
  pedido_en timestamptz not null default now()
);
-- Solo el servidor la lee y la vacía.
alter table public.celulares_app_por_olvidar enable row level security;
revoke all on public.celulares_app_por_olvidar from public, anon, authenticated;

create function private.celular_por_olvidar() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if tg_op = 'INSERT' then
    -- Se volvió a registrar con el mismo identificador antes de borrarlo: ya no hay que borrarlo.
    delete from public.celulares_app_por_olvidar where registro = new.registro;
  elsif not exists (select 1 from auth.users where id = old.user_id) then
    -- Se fue con la cuenta. Los demás borrados no cuentan: el celular sigue en uso o Firebase ya no lo conoce.
    insert into public.celulares_app_por_olvidar (registro) values (old.registro) on conflict do nothing;
  end if;
  return null;
end $$;
revoke all on function private.celular_por_olvidar() from public, anon, authenticated;

create trigger celulares_app_olvidar after insert or delete on public.celulares_app
  for each row execute function private.celular_por_olvidar();

-- Al cerrar la sesión.
create or replace function public.quitar_celular(p_registro text) returns void
language sql security definer set search_path to '' as $$
  with quitado as (delete from public.celulares_app where registro = p_registro and user_id = (select auth.uid()) returning registro)
  insert into public.celulares_app_por_olvidar (registro) select registro from quitado on conflict do nothing
$$;
