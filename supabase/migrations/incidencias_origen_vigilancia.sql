-- Los vigilantes reportan incidencias a la administración: nuevo origen «vigilancia».
alter table public.incidencias drop constraint incidencias_origen_check;
alter table public.incidencias add constraint incidencias_origen_check check (origen = any (array['residente'::text, 'administracion'::text, 'comite'::text, 'vigilancia'::text]));
