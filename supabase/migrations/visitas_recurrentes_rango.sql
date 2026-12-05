-- Aditivo. Una visita recurrente es un pase con rango de fechas y horario: sirve todos los días del rango,
-- dentro del horario, y cada entrada queda como un registro propio ligado al pase.
alter table public.visitas
  add column if not exists fecha_hasta date,
  add column if not exists hora_desde time,
  add column if not exists hora_hasta time,
  add column if not exists pase_id uuid references public.visitas(id) on delete set null;
alter table public.visitas drop constraint if exists visitas_rango_valido;
alter table public.visitas add constraint visitas_rango_valido check (
  (fecha_hasta is null or (fecha_hasta >= fecha and fecha_hasta <= fecha + 92))
  and (hora_desde is null or hora_hasta is null or hora_hasta > hora_desde));
create index if not exists visitas_pase_idx on public.visitas (pase_id) where pase_id is not null;

create or replace function public.registrar_entrada_recurrente(p_pase uuid, p_foto_placa text default null)
 returns uuid language plpgsql security definer set search_path to ''
as $$
declare v public.visitas; ahora timestamp := (now() at time zone 'America/Mexico_City'); hoy date := private.hoy_mx(); nuevo uuid;
begin
  select * into v from public.visitas where id = p_pase for update;
  if not found then raise exception 'Pase no encontrado'; end if;
  if not (select private.tiene_rol(v.condominio_id, array['vigilante','administrador']::public.rol_tge[])) then raise exception 'Sin permiso'; end if;
  if v.tipo <> 'recurrente' or v.fecha_hasta is null or v.pase_id is not null then raise exception 'Este pase no es recurrente.'; end if;
  if v.estado <> 'pendiente' then raise exception 'Este pase ya no es válido.'; end if;
  if hoy < v.fecha or hoy > v.fecha_hasta then raise exception 'El pase no es válido hoy: fuera de las fechas autorizadas.'; end if;
  if (v.hora_desde is not null and ahora::time < v.hora_desde) or (v.hora_hasta is not null and ahora::time > v.hora_hasta) then
    raise exception 'El pase no es válido a esta hora: fuera del horario autorizado.';
  end if;
  if exists (select 1 from public.visitas h where h.pase_id = v.id and h.estado = 'ingreso' and h.salida_en is null and h.ingreso_en >= now() - interval '14 days') then
    raise exception 'Esta visita ya está dentro del condominio. Registra primero su salida.';
  end if;
  insert into public.visitas (condominio_id, residente_id, registrada_por, unidad, visitante, tipo, fecha, horario, vehiculo, estado, ingreso_en, foto_placa, pase_id)
  values (v.condominio_id, v.residente_id, (select auth.uid()), v.unidad, v.visitante, 'recurrente', hoy, v.horario, v.vehiculo, 'ingreso', now(),
          case when p_foto_placa like v.condominio_id::text || '/%' then p_foto_placa end, v.id)
  returning id into nuevo;
  if nuevo is null then raise exception 'Esta entrada ya se registró hace un momento.'; end if;
  return nuevo;
end $$;
revoke all on function public.registrar_entrada_recurrente(uuid, text) from public, anon;
grant execute on function public.registrar_entrada_recurrente(uuid, text) to authenticated;

-- El pase compartido de una visita recurrente sigue disponible hasta su último día.
drop function if exists public.pase_publico(text);
create function public.pase_publico(p_codigo text)
 returns table (condominio text, visitante text, fecha date, horario text, tipo text, estado text, fecha_hasta date)
 language sql stable security definer set search_path to ''
as $$
  select c.nombre, v.visitante, v.fecha, v.horario, v.tipo, v.estado, v.fecha_hasta
  from public.visitas v join public.condominios c on c.id = v.condominio_id
  where v.codigo = upper(trim(p_codigo)) and length(trim(p_codigo)) between 4 and 12 and v.estado in ('pendiente','ingreso')
    and coalesce(v.fecha_hasta, v.fecha) >= current_date - 1
  limit 1
$$;
revoke all on function public.pase_publico(text) from public;
grant execute on function public.pase_publico(text) to anon, authenticated;
