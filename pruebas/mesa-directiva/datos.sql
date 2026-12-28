-- Personas y casas inventadas. 1 Presidente, 2 administradora, 3 y 4 vecinos, 5 comité, 6 vigilante, 7 administrador de otro condominio, 8 vecino bloqueado
truncate auth.users, public.condominios, private.bloqueadas cascade;
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid, 'p' || n || '@ejemplo.test' from generate_series(1, 8) n;
insert into public.perfiles(id, nombre) select id, 'Persona ' || right(id::text, 1) from auth.users;
insert into public.condominios(id, nombre) values ('00000000-0000-0000-0000-0000000000c1', 'Condominio Uno'), ('00000000-0000-0000-0000-0000000000c2', 'Condominio Dos');
insert into public.inscripciones(user_id, condominio_id, rol, unidad, presidente, comite)
  select ('00000000-0000-0000-0000-00000000000' || n)::uuid, ('00000000-0000-0000-0000-0000000000' || c)::uuid, r::public.rol_tge, u, p, k
  from (values (1,'c1','administrador',null,true,false), (1,'c1','residente','1',false,false), (2,'c1','administrador',null,false,false), (3,'c1','residente','3',false,false), (4,'c1','residente','4',false,false),
    (5,'c1','residente','5',false,true), (6,'c1','vigilante',null,false,false), (7,'c2','administrador',null,true,false), (8,'c1','residente','99',false,false)) t(n,c,r,u,p,k);
insert into private.bloqueadas(unidad) values ('99');
insert into public.documentos(id, condominio_id, titulo) values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', 'Reglamento del salón');
insert into public.areas_reservables(condominio_id, nombre, cuota, reembolso, reglamento_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Salón / Palapa', 3200, 2000, '00000000-0000-0000-0000-0000000000d1'), ('00000000-0000-0000-0000-0000000000c1', 'Asador', 0, 0, null), ('00000000-0000-0000-0000-0000000000c2', 'Salón / Palapa', 1000, 0, null);
-- Actúa como una persona, con los permisos de la aplicación, y dice qué pasó
create function public.como(p int, consulta text) returns text language plpgsql as $$
declare n int; m text;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || p, true);
  set local role authenticated;
  begin execute consulta; get diagnostics n = row_count; m := 'guardó ' || n;
  exception when others then m := case when sqlstate = '42501' then 'sin permiso' else sqlerrm end; end;
  reset role; perform set_config('request.jwt.claim.sub', '', true);
  return m;
end $$;
create function public.di(caso text, salio text, espera text) returns void language plpgsql as $$
begin raise notice '% % → %', case when salio like espera then 'ok  ' else 'FALLA' end, caso, salio; end $$;
