-- Videoconferencia en Asambleas: las casas entran por video y votan cada punto en la misma pantalla.
--
-- Aplicar ANTES de publicar el código que la usa. Solo agrega tres columnas y una función, y reemplaza votar con la misma versión
-- más dos cambios (abajo). Con el módulo «Videoconferencia en Asambleas» apagado, que es como queda en todos, nada cambia en la app.
-- No se graba ni se guarda el video ni el audio. Lo único nuevo que se guarda es a qué hora entró cada casa.
--
-- Para deshacer (con el código ya retirado):
--   volver a crear public.votar como estaba (copia al final de este archivo);
--   drop function public.asamblea_video_entrar(uuid, text);
--   alter table public.asambleas drop column video, drop column video_abierta_en;
--   alter table public.asamblea_asistencia drop column conectada_en;

set lock_timeout = '5s';

-- video: se anuncia que habrá videoconferencia. video_abierta_en: la sala está abierta desde esa hora; vacío, cerrada.
alter table public.asambleas
  add column video boolean not null default false,
  add column video_abierta_en timestamptz;
-- A qué hora entró la casa a la videoconferencia por primera vez. Confirmar desde antes no es estar presente: en una Asamblea con
-- video, el quórum cuenta a las casas que entraron y a las que se registraron en persona (lib/asambleas.ts).
alter table public.asamblea_asistencia add column conectada_en timestamptz;

-- Una cuenta de la casa entra a la sala: revisa que pueda, deja registrada la asistencia y dice cuántos segundos le quedan a la sala.
-- El servidor la llama antes de dar cada pase. La sala dura 8 horas como máximo, para que nunca se quede abierta gastando minutos.
create function public.asamblea_video_entrar(p_asamblea uuid, p_unidad text) returns int
language plpgsql security definer set search_path to '' as $$
declare a public.asambleas; v_quedan int; yo uuid := (select auth.uid());
begin
  select * into a from public.asambleas where id = p_asamblea;
  if not found or not (select private.es_residente_de_unidad(a.condominio_id, p_unidad)) then raise exception 'Sin permiso'; end if;
  if not coalesce((select (c.modulos ->> 'asamblea_video')::boolean from public.condominios c where c.id = a.condominio_id), false) then
    raise exception 'La videoconferencia no está activa en este condominio.';
  end if;
  if a.estado not in ('programada', 'en_curso') or a.video_abierta_en is null then raise exception 'La videoconferencia no está abierta.'; end if;
  v_quedan := floor(extract(epoch from a.video_abierta_en + interval '8 hours' - now()));
  if v_quedan <= 0 then raise exception 'La videoconferencia ya terminó.'; end if;
  insert into public.asamblea_asistencia (asamblea_id, unidad, asistente, presencial, registrado_por, conectada_en)
  values (p_asamblea, p_unidad, (select nullif(trim(p.nombre), '') from public.perfiles p where p.id = yo), false, yo, now())
  on conflict (asamblea_id, unidad) do update set conectada_en = coalesce(public.asamblea_asistencia.conectada_en, excluded.conectada_en);
  return v_quedan;
end $$;
revoke all on function public.asamblea_video_entrar(uuid, text) from public, anon;
grant execute on function public.asamblea_video_entrar(uuid, text) to authenticated;

-- Igual que antes, con dos cambios: espera si en ese momento se está cerrando la votación (antes un voto podía entrar después del
-- conteo), y en una Asamblea con video votar desde la app también cuenta como estar presente.
create or replace function public.votar(p_punto uuid, p_unidad text, p_voto text) returns void
language plpgsql security definer set search_path to '' as $$
declare p public.asamblea_puntos; a public.asambleas;
begin
  select * into p from public.asamblea_puntos where id = p_punto for share;
  if not found then raise exception 'Punto no encontrado'; end if;
  select * into a from public.asambleas where id = p.asamblea_id;
  if not (select private.es_residente_de_unidad(a.condominio_id, p_unidad)) then raise exception 'Sin permiso'; end if;
  if p_voto not in ('favor','contra','abstencion') then raise exception 'Voto inválido'; end if;
  if a.estado <> 'en_curso' or not p.votacion or not p.abierta or p.cerrado then raise exception 'La votación de este punto no está abierta.'; end if;
  if not exists (select 1 from public.asamblea_asistencia where asamblea_id = a.id and unidad = p_unidad) then raise exception 'Confirma primero la asistencia de tu unidad.'; end if;
  insert into public.asamblea_votos (punto_id, unidad, voto, registrado_por) values (p_punto, p_unidad, p_voto, (select auth.uid()))
  on conflict (punto_id, unidad) do update set voto = excluded.voto, registrado_por = excluded.registrado_por, creado_en = now();
  if a.video then
    update public.asamblea_asistencia set conectada_en = now() where asamblea_id = a.id and unidad = p_unidad and conectada_en is null;
  end if;
end $$;

-- votar como estaba en producción el 31 de diciembre de 2026, para deshacer:
--
-- create or replace function public.votar(p_punto uuid, p_unidad text, p_voto text) returns void
-- language plpgsql security definer set search_path to '' as $$
-- declare p public.asamblea_puntos; a public.asambleas;
-- begin
--   select * into p from public.asamblea_puntos where id = p_punto;
--   if not found then raise exception 'Punto no encontrado'; end if;
--   select * into a from public.asambleas where id = p.asamblea_id;
--   if not (select private.es_residente_de_unidad(a.condominio_id, p_unidad)) then raise exception 'Sin permiso'; end if;
--   if p_voto not in ('favor','contra','abstencion') then raise exception 'Voto inválido'; end if;
--   if a.estado <> 'en_curso' or not p.votacion or not p.abierta or p.cerrado then raise exception 'La votación de este punto no está abierta.'; end if;
--   if not exists (select 1 from public.asamblea_asistencia where asamblea_id = a.id and unidad = p_unidad) then raise exception 'Confirma primero la asistencia de tu unidad.'; end if;
--   insert into public.asamblea_votos (punto_id, unidad, voto, registrado_por) values (p_punto, p_unidad, p_voto, (select auth.uid()))
--   on conflict (punto_id, unidad) do update set voto = excluded.voto, registrado_por = excluded.registrado_por, creado_en = now();
-- end $$;
