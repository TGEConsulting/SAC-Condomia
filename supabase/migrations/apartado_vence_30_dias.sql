-- La cuota de un apartado de área común vence 30 días después de registrarse el apartado
-- (antes: 5 días antes del evento). Solo aplica a apartados nuevos.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.reservaciones_cuota'::regproc);
  n := replace(d, 'v := greatest(private.hoy_mx(), new.fecha - 5);', 'v := private.hoy_mx() + 30;');
  if n = d then raise exception 'reservaciones_cuota no tiene el texto esperado'; end if;
  execute n;
end $$;
