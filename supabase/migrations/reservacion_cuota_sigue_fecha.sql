-- La cuota de una reservación vence una semana después del día del evento.
-- Si la administración cambia la fecha (o el área) de la reservación, la cuota se actualiza para seguirla.
create or replace function private.reservaciones_cuota_fecha() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if new.cuota_id is not null and (old.fecha is distinct from new.fecha or old.area is distinct from new.area) then
    update public.cuotas
       set vence = new.fecha + 7,
           periodo = date_trunc('month', new.fecha + 7)::date,
           concepto = 'Reservación de ' || new.area || ' · ' || to_char(new.fecha, 'DD/MM/YYYY')
     where id = new.cuota_id and estado <> 'cancelada';
  end if;
  return null;
end $$;

drop trigger if exists reservaciones_cuota_fecha on public.reservaciones;
create trigger reservaciones_cuota_fecha after update of fecha, area on public.reservaciones
  for each row execute function private.reservaciones_cuota_fecha();
