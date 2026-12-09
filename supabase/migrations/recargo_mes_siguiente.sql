-- Recargo el día 1 del mes siguiente: la cuota ordinaria de un mes que no se pagó completa dentro de ese mes
-- recibe el recargo fijo el día 1 del mes siguiente, sin importar cuántos meses deba la unidad.
-- Aplica a las cuotas cuyo periodo es igual o posterior a `recargo_mes_siguiente_desde`;
-- las anteriores (y los demás tipos de cuota) conservan la regla de días de gracia.
-- Bosque de Ahuehuetes: desde la cuota de noviembre de 2026 (primer recargo el 1 de diciembre de 2026).

alter table public.cobranza_reglas add column if not exists recargo_mes_siguiente_desde date;

create or replace function private.aplicar_recargos_core(p_condominio uuid)
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare r public.cobranza_reglas; n int; hoy date := private.hoy_mx();
begin
  select * into r from public.cobranza_reglas where condominio_id = p_condominio;
  if not found or r.recargo_tipo = 'ninguno' or r.recargo_valor <= 0 then return 0; end if;
  if r.recargo_tipo = 'fijo_unico' then
    update public.cuotas c set recargo = r.recargo_valor
    where c.condominio_id = p_condominio and c.estado not in ('pagada','cancelada') and not c.importada and not c.recargo_condonado
      and c.recargo <> r.recargo_valor
      and (
        -- Regla nueva: ordinaria no pagada en su mes → recargo el día 1 del mes siguiente
        (r.recargo_mes_siguiente_desde is not null and c.tipo = 'ordinaria' and c.periodo >= r.recargo_mes_siguiente_desde
          and hoy >= (date_trunc('month', c.periodo) + interval '1 month')::date
          and c.monto + c.recargo - c.monto_pagado > 0.009)
        or
        -- Regla anterior: días de gracia y al menos dos meses adeudados
        ((r.recargo_mes_siguiente_desde is null or c.tipo <> 'ordinaria' or c.periodo is null or c.periodo < r.recargo_mes_siguiente_desde)
          and (select count(distinct date_trunc('month', coalesce(q2.periodo, q2.vence))) from public.cuotas q2 where q2.condominio_id = c.condominio_id and q2.unidad = c.unidad and q2.estado not in ('pagada','cancelada') and q2.tipo <> 'fondo_reserva' and q2.vence < hoy and q2.monto + q2.recargo - q2.monto_pagado > 0.009) >= 2
          and (hoy - c.vence) >= r.dias_gracia)
      );
  else
    update public.cuotas c set recargo = round(
        (case r.recargo_tipo when 'porcentaje' then c.monto * r.recargo_valor / 100 else r.recargo_valor end)
        * ceil((hoy - (c.vence + r.dias_gracia))::numeric / 30), 2)
    where c.condominio_id = p_condominio and c.estado not in ('pagada','cancelada') and not c.importada and not c.recargo_condonado
      and (select count(distinct date_trunc('month', coalesce(q2.periodo, q2.vence))) from public.cuotas q2 where q2.condominio_id = c.condominio_id and q2.unidad = c.unidad and q2.estado not in ('pagada','cancelada') and q2.tipo <> 'fondo_reserva' and q2.vence < hoy and q2.monto + q2.recargo - q2.monto_pagado > 0.009) >= 2 and hoy > c.vence + r.dias_gracia;
  end if;
  get diagnostics n = row_count;
  return n;
end $function$;

update public.cobranza_reglas set recargo_mes_siguiente_desde = '2026-11-01'
where condominio_id = '854207ee-ecb2-439e-898a-37617979ec7c';
