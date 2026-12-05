-- Aditivo. Cuando una reservación se cancela o rechaza y su cuota ya tiene pagos, el administrador decide
-- cuánto devolver: ese monto queda como saldo a favor de la unidad y después se registra la devolución
-- con public.registrar_devolucion_reserva (la misma del reembolso por entrega).
create or replace function public.resolver_cancelacion_reserva(p_id uuid, p_monto numeric, p_motivo text default null)
 returns void language plpgsql security definer set search_path to ''
as $$
declare r public.reservaciones; c public.cuotas; m numeric; mot text; s uuid; f text;
begin
  select * into r from public.reservaciones where id = p_id for update;
  if not found or not (select private.tiene_rol(r.condominio_id, array['administrador']::public.rol_tge[])) then raise exception 'Sin permiso' using errcode = 'P0001'; end if;
  if r.estado not in ('cancelada', 'rechazada') then raise exception 'La reservación no está cancelada.' using errcode = 'P0001'; end if;
  if r.reembolso_estado is not null then raise exception 'La devolución de esta reservación ya fue resuelta.' using errcode = 'P0001'; end if;
  if r.cuota_id is null then raise exception 'Esta reservación no tiene cuota.' using errcode = 'P0001'; end if;
  select * into c from public.cuotas where id = r.cuota_id for update;
  if not found or c.estado = 'cancelada' or c.monto_pagado <= 0 then raise exception 'La cuota de esta reservación no tiene pagos.' using errcode = 'P0001'; end if;
  m := round(coalesce(p_monto, -1), 2);
  if m < 0 or m > c.monto_pagado + 0.009 then raise exception 'La devolución debe estar entre $0 y $%.', to_char(c.monto_pagado, 'FM999,999,990.00') using errcode = 'P0001'; end if;
  mot := nullif(left(btrim(coalesce(p_motivo, '')), 300), '');
  if m < c.monto_pagado - 0.009 and mot is null then raise exception 'Escribe el motivo por el que no se devuelve todo lo pagado.' using errcode = 'P0001'; end if;
  -- Si la cuota solo tenía un pago parcial, se cierra en lo pagado para que no quede como adeudo.
  if c.estado <> 'pagada' then
    update public.cuotas set monto = monto_pagado, recargo = 0, estado = 'pagada', pagada_en = now() where id = c.id;
  end if;
  if m > 0 then
    select a.folio into f from public.abonos a where a.cuota_id = c.id order by a.creado_en desc limit 1;
    insert into public.saldos_favor (condominio_id, unidad, monto, origen_folio, nota, ingreso_registrado)
      values (r.condominio_id, c.unidad, m, coalesce(c.folio, f), 'Devolución por cancelación de ' || r.area || ' · ' || to_char(r.fecha, 'DD/MM/YYYY'), true)
      returning id into s;
  end if;
  update public.reservaciones set reembolso_estado = case when m > 0 then 'autorizado' else 'retenido' end,
    reembolso_autorizado = m, reembolso_resuelto_en = now(), reembolso_motivo = mot, saldo_favor_id = s where id = r.id;
  perform private.notificar_usuario(r.residente_id, r.condominio_id,
    case when m > 0 then 'Devolución autorizada' else 'Pago de reservación no reembolsable' end,
    r.area || ' · ' || to_char(r.fecha, 'DD/MM/YYYY') || case when m > 0 then ' · $' || to_char(m, 'FM999,999,990.00') || ' quedaron como saldo a favor de tu unidad.' else '' end
      || coalesce(' ' || mot, ''), '/residente/comunidad');
end $$;
revoke all on function public.resolver_cancelacion_reserva(uuid, numeric, text) from public, anon;
grant execute on function public.resolver_cancelacion_reserva(uuid, numeric, text) to authenticated;
