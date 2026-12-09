-- La bitácora del vigilante muestra los ingresos de los últimos 7 días, aunque la visita ya se haya retirado.
-- Antes la caseta solo podía leer los pases pendientes y las visitas que seguían dentro.
-- La foto de la placa se lee con la misma regla (storage la permite a quien puede ver la visita); la de la INE sigue siendo solo del administrador.
alter policy visitas_sel on public.visitas using (
  residente_id = (select auth.uid())
  or (select private.es_superadmin())
  or (select private.tiene_rol(condominio_id, array['administrador'::public.rol_tge]))
  or (
    (select private.tiene_rol(condominio_id, array['vigilante'::public.rol_tge]))
    and (
      estado = 'pendiente'
      or (estado = 'ingreso' and salida_en is null and ingreso_en >= now() - interval '14 days')
      or (estado = 'ingreso' and ingreso_en >= now() - interval '7 days')
    )
  )
);
