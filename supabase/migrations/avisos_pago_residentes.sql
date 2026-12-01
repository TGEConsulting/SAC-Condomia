-- Avisar mi pago: cualquier residente activo de la unidad puede enviar el aviso, no solo el propietario.
-- El aviso no registra el pago: la administración lo revisa y lo aprueba o rechaza.
-- Ver cuotas, pagar en línea y los estados de cuenta del banco siguen siendo solo para propietarios.

alter policy avisos_pago_ins on public.avisos_pago with check (
  user_id = (select auth.uid())
  and estado = 'pendiente'
  and (select private.es_residente_de_unidad(condominio_id, unidad))
);
