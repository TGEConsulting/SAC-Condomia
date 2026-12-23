-- App de Condomia para celular: a qué celulares avisar, y no avisar dos veces al mismo.
--
-- Aplicar ANTES de publicar el código que la usa. Agrega una tabla, dos funciones y una columna opcional, y reemplaza
-- interfon_casas para que cuente también la app. Sin la cuenta de Firebase nada cambia: la tabla se queda vacía.
-- No se guarda ningún teléfono: el registro es un identificador al azar que Firebase le da a la app instalada. «aparato» es una
-- huella del modelo revuelta con la cuenta (src/lib/push.ts): no dice cuál es, solo sirve para reconocer que el navegador y la
-- app de una persona están en el mismo celular y que suene uno solo.
--
-- Para deshacer (con el código ya retirado):
--   volver a crear public.interfon_casas como está en interfon_caseta.sql;
--   drop function public.registrar_celular(text, text), public.quitar_celular(text);
--   drop table public.celulares_app;
--   alter table public.suscripciones_push drop column aparato;

set lock_timeout = '5s';

create table public.celulares_app (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  registro text not null unique check (registro ~ '^[A-Za-z0-9_:-]{10,255}$'),
  aparato text check (char_length(aparato) <= 64),
  creado_en timestamptz not null default now(),
  visto_en timestamptz not null default now()
);
create index celulares_app_user_id_idx on public.celulares_app (user_id);
-- Nadie la lee desde la app, ni su dueño: solo el servidor, para mandar los avisos.
alter table public.celulares_app enable row level security;
revoke all on public.celulares_app from public, anon, authenticated;

alter table public.suscripciones_push add column aparato text check (char_length(aparato) <= 64);

-- El celular avisa a la cuenta que tiene abierta. Si antes la tenía otra persona, deja de avisarle a ella.
create function public.registrar_celular(p_registro text, p_aparato text default null) returns void
language plpgsql security definer set search_path to '' as $$
declare yo uuid := (select auth.uid());
begin
  if yo is null then raise exception 'Sin permiso'; end if;
  insert into public.celulares_app (user_id, registro, aparato) values (yo, p_registro, p_aparato)
  on conflict (registro) do update set user_id = excluded.user_id, aparato = excluded.aparato, visto_en = now();
  -- Tope por cuenta: se quedan los diez usados más recientemente.
  delete from public.celulares_app where user_id = yo and id not in
    (select c.id from public.celulares_app c where c.user_id = yo order by c.visto_en desc, c.id limit 10);
end $$;

create function public.quitar_celular(p_registro text) returns void
language sql security definer set search_path to '' as $$
  delete from public.celulares_app where registro = p_registro and user_id = (select auth.uid())
$$;

revoke all on function public.registrar_celular(text, text), public.quitar_celular(text) from public, anon;
grant execute on function public.registrar_celular(text, text), public.quitar_celular(text) to authenticated;

-- Igual que en interfon_caseta.sql, con un cambio: también se le puede avisar a la casa que usa la app.
create or replace function public.interfon_casas(p_condominio uuid) returns table (unidad text, aviso text)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not (select private.tiene_rol(p_condominio, array['vigilante']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if not private.interfon_activo(p_condominio) then raise exception 'El interfón no está activo en este condominio.' using errcode = 'P0001'; end if;
  return query
  select u.numero,
    case when count(i.user_id) = 0 then 'sin_cuenta' when count(s.id) + count(c.id) = 0 then 'sin_avisos' else 'con_avisos' end
  from public.unidades u
  left join public.inscripciones i on i.condominio_id = u.condominio_id and i.unidad = u.numero and i.rol = 'residente' and i.estado = 'activo'
  left join public.suscripciones_push s on s.user_id = i.user_id
  left join public.celulares_app c on c.user_id = i.user_id
  where u.condominio_id = p_condominio and u.activa
  group by u.numero
  order by lpad(u.numero, 8, '0');
end $$;
