-- Veinte casas con cuenta (de la 201 a la 220) además de las de la base de la voz. Todo inventado.
insert into auth.users select ('00000000-0000-0000-0000-0000000002' || lpad(n::text, 2, '0'))::uuid, 'casa' || n || '@ejemplo.test' from generate_series(1, 20) n;
insert into public.perfiles(id, nombre, correo) select ('00000000-0000-0000-0000-0000000002' || lpad(n::text, 2, '0'))::uuid, 'Vecino ' || n, 'casa' || n || '@ejemplo.test' from generate_series(1, 20) n;
insert into public.unidades(condominio_id, numero) select 'a0000000-0000-0000-0000-000000000001', (200 + n)::text from generate_series(1, 20) n;
insert into public.inscripciones(id, user_id, condominio_id, rol, unidad, creado_en) select ('b0000000-0000-0000-0000-0000000002' || lpad(n::text, 2, '0'))::uuid, ('00000000-0000-0000-0000-0000000002' || lpad(n::text, 2, '0'))::uuid, 'a0000000-0000-0000-0000-000000000001', 'residente', (200 + n)::text, now() - interval '1 year' from generate_series(1, 20) n;
update public.condominios set modulos = modulos || '{"asambleas":true,"asamblea_video":true}' where id = 'a0000000-0000-0000-0000-000000000001';
insert into public.asambleas(id, condominio_id, titulo, tipo, fecha, lugar, quorum_pct) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Asamblea ordinaria 2027', 'ordinaria', now(), 'Salón de usos múltiples', 30),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'Asamblea de otro condominio', 'ordinaria', now(), null, 50);
insert into public.asamblea_puntos(id, asamblea_id, orden, titulo, descripcion, votacion) values
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 1, 'Informe de la administración', null, false),
  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 2, 'Aprobación del presupuesto 2027', 'Incluye mantenimiento de la alberca y de las áreas verdes.', true),
  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', 3, 'Cambio de empresa de jardinería', null, true);
