-- Corrige la regla de la palapa (Edgar, 28/12/2026): al fondo de cuota extraordinaria llega solo la diferencia entre lo pagado y
-- lo reembolsado. El pago y el reembolso cuentan en el fondo ordinario; al resolver el reembolso en Reservaciones (autorizado o
-- retenido, por entrega o por cancelación) la diferencia pasa sola, como traspaso entre fondos. Antes de eso no se mueve nada.
-- Aplica a los lugares cuyo nombre dice «palapa». Requiere reservacion_palapa_automatica.sql y va antes del código.
set local lock_timeout = '5s';

-- 1) Las cuotas de palapa con el reembolso sin resolver cuentan en el fondo ordinario
update public.cuotas q set fondo = 'ordinario'
  where q.fondo = 'extraordinario' and q.proyecto_id is null
    and exists (select 1 from public.reservaciones r where r.cuota_id = q.id and r.area ~* 'palapa' and r.reembolso_estado is null);

-- 2) Si su ingreso ya se registró aparte en la cuota extraordinaria, la cuota se marca ahí para que la diferencia no pase dos veces
update public.cuotas q set fondo = 'extraordinario'
  where q.fondo = 'ordinario' and q.proyecto_id is null
    and exists (select 1 from public.reservaciones r where r.cuota_id = q.id and r.area ~* 'palapa' and r.reembolso_estado is null)
    and not exists (select 1 from public.abonos a where a.cuota_id = q.id and not a.sin_ingreso)
    and exists (select 1 from public.abonos a join public.ingresos_varios v on v.condominio_id = a.condominio_id and v.fecha = a.fecha and v.monto = a.monto
                where a.cuota_id = q.id and v.tipo = 'reservacion_palapa' and v.fondo = 'extraordinario');

-- 3) Funciones: se cambia solo el fragmento; si alguno no está tal cual, no se aplica nada
do $mig$
declare c record; d text; n int;
begin
  for c in select * from (values
    -- Al apartar: la cuota nace en el fondo ordinario, como las de los demás lugares
    (1, 'private.reservaciones_cuota', $a$case when new.area ~* 'palapa' then 'extraordinario' else 'ordinario' end)$a$, $b$'ordinario')$b$),
    -- Al devolver: sale del fondo al que entró la cuota
    (2, 'public.registrar_devolucion_reserva', $a$case when r.area ~* 'palapa' then 'extraordinario' else 'ordinario' end);$a$,
        $b$case when r.area ~* 'palapa' then coalesce((select q.fondo from public.cuotas q where q.id = r.cuota_id), 'ordinario') else 'ordinario' end);$b$),
    -- Lo registrado a mano sin elegir fondo
    (3, 'public.estado_fondos', $a$when v.tipo = 'reservacion_palapa' then 'extraordinario'$a$, $b$when v.tipo = 'reservacion_palapa' then 'ordinario'$b$),
    (4, 'public.estado_fondos', $a$ar.nombre ~* 'palapa') then 'extraordinario'$a$, $b$ar.nombre ~* 'palapa') then 'ordinario'$b$)
  ) as t(orden, funcion, antes, despues) order by orden loop
    d := pg_get_functiondef(c.funcion::regproc);
    n := (length(d) - length(replace(d, c.antes, ''))) / length(c.antes);
    if n = 0 and position(c.despues in d) > 0 then continue; end if; -- ya aplicado
    if n <> 1 then raise exception '%: el fragmento % aparece % veces', c.funcion, c.orden, n; end if;
    execute replace(d, c.antes, c.despues);
  end loop;
end $mig$;

-- 4) Al resolver el reembolso, la diferencia pasa del fondo ordinario al de cuota extraordinaria
create or replace function private.reservaciones_diferencia_fondo() returns trigger
language plpgsql security definer set search_path to '' as $function$
declare c public.cuotas; dif numeric;
begin
  select * into c from public.cuotas where id = new.cuota_id;
  -- Los recargos tienen su propio fondo: la diferencia se calcula sobre la cuota
  if not found or c.fondo is distinct from 'ordinario' then return null; end if;
  dif := round(least(c.monto_pagado, c.monto) - coalesce(new.reembolso_autorizado, 0), 2);
  if dif > 0 then
    insert into public.fondos_traspasos (condominio_id, fecha, origen, destino, monto, concepto, registrado_por)
      values (new.condominio_id, private.hoy_mx(), 'ordinario', 'extraordinario', dif,
        'Diferencia de la reservación de palapa · ' || to_char(new.fecha, 'DD/MM/YYYY') || ' · unidad ' || c.unidad, (select auth.uid()));
  end if;
  return null;
end $function$;
revoke all on function private.reservaciones_diferencia_fondo() from public, anon, authenticated;

drop trigger if exists reservaciones_diferencia_fondo on public.reservaciones;
create trigger reservaciones_diferencia_fondo after update of reembolso_estado on public.reservaciones
  for each row when (old.reembolso_estado is null and new.reembolso_estado is not null and new.cuota_id is not null and new.area ~* 'palapa')
  execute function private.reservaciones_diferencia_fondo();

-- Para regresar: quitar el disparador y su función, y aplicar los cambios de 3) al revés («despues» → «antes»).
