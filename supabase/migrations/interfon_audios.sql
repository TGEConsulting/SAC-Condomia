-- Mensajes de voz en el chat del interfón.
-- El audio se sube al bucket privado interfon_audios en <condominio>/<casa>/<archivo>; el mensaje guarda la ruta.
-- Puede leer un audio quien puede leer su mensaje (misma regla que interfon_mensajes_sel).
-- Si quien grabó prefirió escribir lo que dijo, eso llega como un mensaje de texto normal: aquí no cambia nada.

alter table public.interfon_mensajes
  add column if not exists audio text,
  add column if not exists segundos smallint check (segundos between 1 and 120);
grant select (audio, segundos) on public.interfon_mensajes to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('interfon_audios', 'interfon_audios', false, 2097152, array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/x-m4a'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Sube la caseta del condominio o alguien de esa casa, y solo dentro de su carpeta.
drop policy if exists interfon_audios_ins on storage.objects;
create policy interfon_audios_ins on storage.objects for insert to authenticated with check (
  bucket_id = 'interfon_audios'
  and case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and (storage.foldername(name))[2] is not null then
    (select private.interfon_activo(((storage.foldername(name))[1])::uuid))
    and (
      (select private.tiene_rol(((storage.foldername(name))[1])::uuid, array['vigilante']::public.rol_tge[]))
      or (select private.es_residente_de_unidad(((storage.foldername(name))[1])::uuid, (storage.foldername(name))[2]))
    )
  else false end
);

-- Se escucha si se puede leer el mensaje que lo lleva (la consulta pasa por las reglas de interfon_mensajes).
drop policy if exists interfon_audios_sel on storage.objects;
create policy interfon_audios_sel on storage.objects for select to authenticated using (
  bucket_id = 'interfon_audios'
  and exists (select 1 from public.interfon_mensajes m where m.audio = objects.name)
);

create or replace function public.interfon_enviar_audio(p_condominio uuid, p_unidad text, p_de text, p_audio text, p_segundos int)
returns void language plpgsql security definer set search_path to '' as $$
declare v_avisar boolean; v_quien text := case p_de when 'caseta' then 'la caseta' else 'la casa ' || p_unidad end;
begin
  perform private.interfon_exigir_lado(p_condominio, p_unidad, p_de);
  if p_segundos is null or p_segundos not between 1 and 120 then raise exception 'El audio debe durar entre 1 segundo y 2 minutos.' using errcode = 'P0001'; end if;
  -- Solo un archivo que esta misma persona subió a la carpeta de esa casa, y una sola vez.
  if p_audio is null or p_audio not like p_condominio::text || '/' || p_unidad || '/%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'interfon_audios' and o.name = p_audio and o.owner_id = (select auth.uid())::text)
     or exists (select 1 from public.interfon_mensajes m where m.audio = p_audio) then
    raise exception 'No se encontró el audio. Grábalo de nuevo.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_condominio::text || '|' || p_unidad || '|' || p_de, 0));
  if (select count(*) filter (where m.creado_en > now() - interval '1 minute') >= 10 or count(*) >= 60
      from public.interfon_mensajes m where m.condominio_id = p_condominio and m.unidad = p_unidad and m.de = p_de and m.creado_en > now() - interval '1 hour') then
    raise exception 'Espera un momento antes de enviar otro mensaje.' using errcode = 'P0001';
  end if;
  v_avisar := not exists (select 1 from public.interfon_mensajes m where m.condominio_id = p_condominio and m.unidad = p_unidad and m.de = p_de and m.leido_en is null and m.creado_en > now() - interval '1 minute');
  insert into public.interfon_mensajes (condominio_id, unidad, de, texto, autor_id, audio, segundos)
  values (p_condominio, p_unidad, p_de, '🎤 Mensaje de voz', (select auth.uid()), p_audio, p_segundos);
  if v_avisar then
    if p_de = 'caseta' then
      perform private.avisar_unidad(p_condominio, p_unidad, 'Mensaje de voz de la caseta', 'Casa ' || p_unidad || '. Toca para escucharlo.', '/residente/interfon');
    else
      perform private.avisar_roles(p_condominio, array['vigilante'], 'Mensaje de voz de ' || v_quien, 'Toca para escucharlo.', '/vigilante/interfon');
    end if;
  end if;
end $$;
revoke all on function public.interfon_enviar_audio(uuid, text, text, text, int) from public, anon;
grant execute on function public.interfon_enviar_audio(uuid, text, text, text, int) to authenticated;

-- Para la limpieza diaria (api/cron/retencion): audios cuyo mensaje ya se borró, o que se subieron y nunca se enviaron.
create or replace function public.interfon_audios_huerfanos() returns setof text
language sql stable security definer set search_path to '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'interfon_audios' and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.interfon_mensajes m where m.audio = o.name)
  limit 500
$$;
revoke all on function public.interfon_audios_huerfanos() from public, anon, authenticated;
grant execute on function public.interfon_audios_huerfanos() to service_role;
