-- App de Condomia para celular: cifrar cada aviso para que Google, que lo entrega, no pueda leerlo.
--
-- Va después de celulares_app.sql y ANTES de publicar el código que la usa. Agrega a cada celular dos claves, las mismas dos que
-- ya se guardan de cada navegador en suscripciones_push: p256dh (pública) y auth. Con ellas Condomia cierra el aviso; abrirlo
-- requiere además la clave privada, que se crea en el celular y nunca sale de ahí.
-- Son obligatorias: un celular sin claves no se puede registrar, y así no hay a quién mandarle un aviso legible.
-- Si la tabla ya tuviera celulares, esta migración se detiene sin cambiar nada: hoy está vacía porque la app no se ha publicado.
--
-- Para deshacer (con el código ya retirado; los celulares se vuelven a registrar solos al abrir la app):
--   drop function public.registrar_celular(text, text, text, text);
--   alter table public.celulares_app drop column p256dh, drop column auth;
--   volver a crear public.registrar_celular(text, text) y sus permisos como están en celulares_app.sql.

set lock_timeout = '5s';

alter table public.celulares_app
  add column p256dh text not null check (p256dh ~ '^B[A-P][A-Za-z0-9_-]{85}$'),
  add column auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$');

-- La anterior registraba sin claves. No la usa nadie: el código que la llamaba no se ha publicado.
drop function public.registrar_celular(text, text);

-- El celular avisa a la cuenta que tiene abierta. Si antes la tenía otra persona, deja de avisarle a ella.
create function public.registrar_celular(p_registro text, p_p256dh text, p_auth text, p_aparato text default null) returns void
language plpgsql security definer set search_path to '' as $$
declare yo uuid := (select auth.uid());
begin
  if yo is null then raise exception 'Sin permiso'; end if;
  insert into public.celulares_app (user_id, registro, p256dh, auth, aparato) values (yo, p_registro, p_p256dh, p_auth, p_aparato)
  on conflict (registro) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, aparato = excluded.aparato, visto_en = now();
  -- Tope por cuenta: se quedan los diez usados más recientemente.
  delete from public.celulares_app where user_id = yo and id not in
    (select c.id from public.celulares_app c where c.user_id = yo order by c.visto_en desc, c.id limit 10);
end $$;

revoke all on function public.registrar_celular(text, text, text, text) from public, anon;
grant execute on function public.registrar_celular(text, text, text, text) to authenticated;
