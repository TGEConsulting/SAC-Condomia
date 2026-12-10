-- La cuota de un apartado de área común vence 7 días después de la fecha del evento
-- (antes: 5 días antes del evento). Solo aplica a apartados nuevos.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.reservaciones_cuota'::regproc);
  n := replace(d, 'v := greatest(private.hoy_mx(), new.fecha - 5);', 'v := new.fecha + 7;');
  n := replace(n, 'v := private.hoy_mx() + 30;', 'v := new.fecha + 7;');
  if n = d then raise exception 'reservaciones_cuota no tiene el texto esperado'; end if;
  execute n;
end $$;
