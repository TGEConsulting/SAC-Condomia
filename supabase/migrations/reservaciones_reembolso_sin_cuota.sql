-- El reembolso por entrega también aplica a reservaciones sin cuota en el sistema (las que ya estaban reservadas).
create or replace function public.resolver_entrega_area(p_id uuid, p_monto numeric, p_motivo text default null)
 returns void language plpgsql security definer set search_path to ''
as $$
declare r public.reservaciones; c public.cuotas; m numeric; mot text; s uuid; u text;
begin
  select * into r from public.reservaciones where id = p_id for update;
  if not found or not (select private.tiene_rol(r.condominio_id, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso' using errcode = 'P0001'; end if;
  if r.estado <> 'aprobada' or r.fecha > private.hoy_mx() then raise exception 'Solo se revisa la entrega de reservaciones que ya se llevaron a cabo.' using errcode = 'P0001'; end if;
  if r.reembolso_estado is not null then raise exception 'La entrega de esta reservación ya fue revisada.' using errcode = 'P0001'; end if;
  if r.reembolso <= 0 then raise exception 'Esta reservación no tiene reembolso.' using errcode = 'P0001'; end if;
  -- Las reservaciones anteriores a la cuota automática no tienen cuota en el sistema: su reembolso lo asignó la administración.
  if r.cuota_id is not null then
    select * into c from public.cuotas where id = r.cuota_id;
    if not found or c.estado <> 'pagada' then raise exception 'La cuota de esta reservación no está pagada.' using errcode = 'P0001'; end if;
  end if;
  u := coalesce(c.unidad, r.unidad);
  if u is null then raise exception 'La reservación no tiene unidad.' using errcode = 'P0001'; end if;
  m := round(coalesce(p_monto, -1), 2);
  if m < 0 or m > r.reembolso + 0.009 then raise exception 'El reembolso debe estar entre $0 y $%.', to_char(r.reembolso, 'FM999,999,990.00') using errcode = 'P0001'; end if;
  mot := nullif(left(btrim(coalesce(p_motivo, '')), 300), '');
  if m < r.reembolso - 0.009 and mot is null then raise exception 'Escribe el motivo por el que se retiene el reembolso.' using errcode = 'P0001'; end if;
  if m > 0 then
    insert into public.saldos_favor (condominio_id, unidad, monto, origen_folio, nota, ingreso_registrado)
      values (r.condominio_id, u, m, c.folio, 'Reembolso por entrega de ' || r.area || ' · ' || to_char(r.fecha, 'DD/MM/YYYY'), true)
      returning id into s;
  end if;
  update public.reservaciones set reembolso_estado = case when m > 0 then 'autorizado' else 'retenido' end,
    reembolso_autorizado = m, reembolso_resuelto_en = now(), reembolso_motivo = mot, saldo_favor_id = s where id = r.id;
  perform private.notificar_usuario(r.residente_id, r.condominio_id,
    case when m > 0 then 'Reembolso autorizado' else 'Reembolso retenido' end,
    r.area || ' · ' || to_char(r.fecha, 'DD/MM/YYYY') || case when m > 0 then ' · $' || to_char(m, 'FM999,999,990.00') || ' quedaron como saldo a favor de tu unidad.' else '' end
      || coalesce(' ' || mot, ''), '/residente/comunidad');
end $$;
