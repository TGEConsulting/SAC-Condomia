-- La cuenta del vigilante deja de leer lo que ninguna pantalla de la caseta usa:
--   · las incidencias que reportaron otras personas (y sus fotos, que se leen con esta misma regla);
--   · los tags de acceso y la bitácora de accesos con tag (también a través de vista_bitacora_accesos).
-- Sigue leyendo las incidencias que él mismo reportó, y sigue pudiendo reportar. Administración, comité,
-- superadministración, quien reporta y el proveedor asignado leen lo mismo que antes.
--
-- Aplica a todos los condominios. No cambia datos ni necesita cambios de código: se puede aplicar antes o después.
--
-- Para deshacer, se vuelven a poner las reglas anteriores:
--   alter policy incidencias_sel on public.incidencias using (
--     reportada_por = (select auth.uid()) or proveedor_id = (select auth.uid())
--     or (select private.tiene_rol(condominio_id, array['administrador','comite','vigilante']::public.rol_tge[]))
--     or (select private.es_superadmin()));
--   alter policy tags_acceso_leer on public.tags_acceso using (
--     private.tiene_rol(condominio_id, array['administrador','comite','vigilante']::public.rol_tge[]) or private.es_superadmin());
--   alter policy bitacora_accesos_leer on public.bitacora_accesos using (
--     private.tiene_rol(condominio_id, array['administrador','comite','vigilante']::public.rol_tge[]) or private.es_superadmin());

set lock_timeout = '5s';

alter policy incidencias_sel on public.incidencias using (
  reportada_por = (select auth.uid())
  or proveedor_id = (select auth.uid())
  or (select private.tiene_rol(condominio_id, array['administrador', 'comite']::public.rol_tge[]))
  or (select private.es_superadmin())
);

alter policy tags_acceso_leer on public.tags_acceso using (
  private.tiene_rol(condominio_id, array['administrador', 'comite']::public.rol_tge[])
  or private.es_superadmin()
);

alter policy bitacora_accesos_leer on public.bitacora_accesos using (
  private.tiene_rol(condominio_id, array['administrador', 'comite']::public.rol_tge[])
  or private.es_superadmin()
);
