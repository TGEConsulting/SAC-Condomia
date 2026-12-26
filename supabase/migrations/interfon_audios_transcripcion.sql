-- Mensajes de voz con lo que se reconoció al grabar: se guarda como texto del mensaje («🎤 …»),
-- para leerlo sin escuchar el audio. Sin transcripción queda «🎤 Mensaje de voz», como antes.
drop function if exists public.interfon_enviar_audio(uuid, text, text, text, int);
create or replace function public.interfon_enviar_audio(p_condominio uuid, p_unidad text, p_de text, p_audio text, p_segundos int, p_transcripcion text default null)
returns void language plpgsql security definer set search_path to '' as $$
declare v_avisar boolean; v_texto text := nullif(btrim(left(coalesce(p_transcripcion, ''), 280)), ''); v_quien text := case p_de when 'caseta' then 'la caseta' else 'la casa ' || p_unidad end;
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
  values (p_condominio, p_unidad, p_de, coalesce('🎤 ' || v_texto, '🎤 Mensaje de voz'), (select auth.uid()), p_audio, p_segundos);
  if v_avisar then
    if p_de = 'caseta' then
      perform private.avisar_unidad(p_condominio, p_unidad, 'Mensaje de voz de la caseta', 'Casa ' || p_unidad || '. Toca para escucharlo.', '/residente/interfon');
    else
      perform private.avisar_roles(p_condominio, array['vigilante'], 'Mensaje de voz de ' || v_quien, 'Toca para escucharlo.', '/vigilante/interfon');
    end if;
  end if;
end $$;
revoke all on function public.interfon_enviar_audio(uuid, text, text, text, int, text) from public, anon;
grant execute on function public.interfon_enviar_audio(uuid, text, text, text, int, text) to authenticated;

