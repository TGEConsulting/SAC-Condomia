-- El vigilante también ve las visitas que entraron ayer y siguen dentro, para poder registrar su salida.
alter policy visitas_sel on public.visitas using (
  residente_id = (select auth.uid())
  or (select private.es_superadmin())
  or (select private.tiene_rol(condominio_id, array['administrador']::public.rol_tge[]))
  or (
    (select private.tiene_rol(condominio_id, array['vigilante']::public.rol_tge[]))
    and (
      estado = 'pendiente'
      or (
        estado = 'ingreso'
        and salida_en is null
        and ingreso_en >= ((date_trunc('day', now() at time zone 'America/Mexico_City') - interval '1 day') at time zone 'America/Mexico_City')
      )
    )
  )
);
