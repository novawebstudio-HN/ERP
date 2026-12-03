-- =============================================================================
-- Pruebas del H5 (pases QR y garita): quién obtiene la firma de un pase, el
-- pase del residente, la revisión automática de eventos sincronizados (uso
-- repetido de un pase de un solo uso, pase revocado, fuera de vigencia), lo
-- que la garita guarda sin conexión y que nadie lee la clave privada.
-- Se ejecutan con: npm run supabase:pruebas
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.como(p_usuario uuid, p_aal text default 'aal1')
returns void
language plpgsql
as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_usuario, 'role', 'authenticated', 'aal', p_aal)::text,
    true
  );
  execute 'set local role authenticated';
end;
$$;

create function pg_temp.salir()
returns void
language plpgsql
as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create temp table ids as
select
  '00000000-0000-4000-a000-000000000001'::uuid as administracion,
  '00000000-0000-4000-a000-000000000005'::uuid as rosa,
  '00000000-0000-4000-a000-000000000006'::uuid as ivan,
  '00000000-0000-4000-a000-000000000008'::uuid as guardia,
  '00000000-0000-4000-a000-000000000009'::uuid as guardia2,
  (select id from public.casas where codigo = 'B-14') as b14,
  (select id from public.casas where codigo = 'B-12') as b12;
grant select on ids to authenticated;

-- Pases de prueba (como sistema).
insert into public.pases_acceso (id, casa_id, tipo, nombre_visita, valido_desde, valido_hasta, uso_unico, emitido_por)
select '10000000-0000-4000-a000-000000000001'::uuid, b14, 'visita'::public.tipo_pase, 'Visita de un uso',
       now() - interval '1 hour', now() + interval '1 day', true, rosa from ids
union all
select '10000000-0000-4000-a000-000000000002'::uuid, b14, 'visita'::public.tipo_pase, 'Visita revocada',
       now() - interval '1 hour', now() + interval '1 day', false, rosa from ids
union all
select '10000000-0000-4000-a000-000000000003'::uuid, b12, 'visita'::public.tipo_pase, 'Visita de B-12',
       now() - interval '1 hour', now() + interval '1 day', false, ivan from ids;
grant select on ids to authenticated;

-- -----------------------------------------------------------------------------
-- 1. Firma: quién puede obtener los datos de un pase
-- -----------------------------------------------------------------------------
select pg_temp.como((select rosa from ids));
select is(
  (select codigo_casa from public.datos_para_firmar_pase('10000000-0000-4000-a000-000000000001')),
  'B-14',
  'Residente: obtiene los datos para firmar un pase de su casa'
);
select throws_ok(
  $$ select * from public.datos_para_firmar_pase('10000000-0000-4000-a000-000000000003') $$,
  '42501', null,
  'Residente: no obtiene la firma de un pase de otra casa'
);
select pg_temp.salir();

select pg_temp.como((select guardia from ids));
select throws_ok(
  $$ select * from public.datos_para_firmar_pase('10000000-0000-4000-a000-000000000001') $$,
  '42501', null,
  'Guardia: no obtiene la firma de los pases (solo los valida)'
);
select pg_temp.salir();

select pg_temp.como((select administracion from ids), 'aal2');
select is(
  (select codigo_casa from public.datos_para_firmar_pase('10000000-0000-4000-a000-000000000003')),
  'B-12',
  'Administración con MFA: obtiene los datos de cualquier pase'
);
select pg_temp.salir();

-- Revocar (como residente, sus visitas).
select pg_temp.como((select rosa from ids));
update public.pases_acceso
   set revocado_en = now(), motivo_revocacion = 'Ya no viene'
 where id = '10000000-0000-4000-a000-000000000002';
select throws_ok(
  $$ select * from public.datos_para_firmar_pase('10000000-0000-4000-a000-000000000002') $$,
  '22023', 'El pase fue revocado.',
  'Un pase revocado no se vuelve a firmar'
);
select throws_ok(
  $$ update public.pases_acceso set valido_hasta = now() + interval '1 year'
      where id = '10000000-0000-4000-a000-000000000001' $$,
  '42501', null,
  'Residente: no puede alargar la vigencia de un pase'
);
select pg_temp.salir();

-- -----------------------------------------------------------------------------
-- 2. Pase del residente
-- -----------------------------------------------------------------------------
select pg_temp.como((select rosa from ids));
create temp table pase_rosa as select public.emitir_pase_residente() as id;
select is(
  (select tipo::text from public.pases_acceso where id = (select id from pase_rosa)),
  'residente',
  'Residente: obtiene su pase de residente'
);
select is(
  public.emitir_pase_residente(),
  (select id from pase_rosa),
  'Si el pase sigue vigente, se devuelve el mismo (no se crea otro)'
);
select ok(
  (select valido_hasta between now() + interval '29 days' and now() + interval '31 days'
     from public.pases_acceso where id = (select id from pase_rosa)),
  'El pase de residente vale los días configurados (30)'
);
select throws_ok(
  $$ select public.emitir_pase_residente((select b12 from ids)) $$,
  '42501', null,
  'Residente: no pide pases de otra casa'
);
select throws_ok(
  $$ insert into public.pases_acceso (casa_id, tipo, valido_desde, valido_hasta, emitido_por)
     select b14, 'residente', now(), now() + interval '10 years', rosa from ids $$,
  '42501', null,
  'Residente: no crea pases de residente a su gusto (solo con emitir_pase_residente)'
);
select pg_temp.salir();

select pg_temp.como((select ivan from ids));
select throws_ok(
  format($$ select * from public.datos_para_firmar_pase(%L) $$, (select id from pase_rosa)),
  '42501', null,
  'El pase de residente es personal: otra persona no lo obtiene'
);
select pg_temp.salir();

select pg_temp.como((select guardia from ids));
select throws_ok(
  $$ select public.emitir_pase_residente() $$,
  '42501', null,
  'Guardia sin casa: no obtiene pase de residente'
);
select pg_temp.salir();

-- -----------------------------------------------------------------------------
-- 3. Eventos que sincroniza la garita
-- -----------------------------------------------------------------------------
select pg_temp.como((select guardia from ids));
insert into public.eventos_acceso (id, pase_id, casa_id, direccion, guardia_id, ocurrido_en, sin_conexion, requiere_revision)
select '20000000-0000-4000-a000-000000000001'::uuid, '10000000-0000-4000-a000-000000000001',
       b12, 'entrada', guardia, now() - interval '30 minutes', true, false
  from ids;
select pg_temp.salir();

select is(
  (select casa_id from public.eventos_acceso where id = '20000000-0000-4000-a000-000000000001'),
  (select b14 from ids),
  'La casa del evento es la del pase, aunque el celular mande otra'
);
select is(
  (select requiere_revision from public.eventos_acceso where id = '20000000-0000-4000-a000-000000000001'),
  false,
  'Primera entrada con un pase de un solo uso: no requiere revisión'
);

-- Otro celular, sin conexión, aceptó el mismo pase de un solo uso.
select pg_temp.como((select guardia2 from ids));
insert into public.eventos_acceso (id, pase_id, casa_id, direccion, guardia_id, ocurrido_en, sin_conexion)
select '20000000-0000-4000-a000-000000000002'::uuid, '10000000-0000-4000-a000-000000000001',
       b14, 'entrada', guardia2, now() - interval '20 minutes', true
  from ids;
-- Reenviar el mismo evento (reintento de sincronización) no lo duplica.
insert into public.eventos_acceso (id, pase_id, casa_id, direccion, guardia_id, ocurrido_en, sin_conexion)
select '20000000-0000-4000-a000-000000000002'::uuid, '10000000-0000-4000-a000-000000000001',
       b14, 'entrada', guardia2, now() - interval '20 minutes', true
  from ids
on conflict (id) do nothing;
select pg_temp.salir();

select is(
  (select count(*)::int from public.eventos_acceso
    where pase_id = '10000000-0000-4000-a000-000000000001' and requiere_revision),
  2,
  'Uso repetido de un pase de un solo uso: las dos entradas quedan para revisión'
);
select is(
  (select count(*)::int from public.eventos_acceso where pase_id = '10000000-0000-4000-a000-000000000001'),
  2,
  'Reenviar un evento ya sincronizado no lo duplica'
);
select matches(
  (select motivo_revision from public.eventos_acceso where id = '20000000-0000-4000-a000-000000000002'),
  'un solo uso',
  'El motivo de la revisión lo explica'
);

-- La salida con el mismo pase no es un uso repetido.
select pg_temp.como((select guardia from ids));
insert into public.eventos_acceso (pase_id, casa_id, direccion, guardia_id, ocurrido_en)
select '10000000-0000-4000-a000-000000000001'::uuid, b14, 'salida', guardia, now() from ids;
-- Pase revocado usado después de revocarlo.
insert into public.eventos_acceso (id, pase_id, casa_id, direccion, guardia_id, ocurrido_en, sin_conexion)
select '20000000-0000-4000-a000-000000000003'::uuid, '10000000-0000-4000-a000-000000000002',
       b14, 'entrada', guardia, now(), true from ids;
-- Pase usado antes de su vigencia (el celular de la garita lo aceptó mal).
insert into public.eventos_acceso (id, pase_id, casa_id, direccion, guardia_id, ocurrido_en)
select '20000000-0000-4000-a000-000000000004'::uuid, '10000000-0000-4000-a000-000000000003',
       b12, 'entrada', guardia, now() - interval '3 hours' from ids;
-- Un guardia no marca un evento como ya revisado al enviarlo.
insert into public.eventos_acceso (id, casa_id, direccion, guardia_id, ocurrido_en, requiere_revision, sincronizado_en, nota)
select '20000000-0000-4000-a000-000000000005'::uuid, b12, 'entrada', guardia,
       now() + interval '2 hours', false, now() - interval '5 days', 'Visita sin anuncio' from ids;
select pg_temp.salir();

select is(
  (select count(*)::int from public.eventos_acceso
    where pase_id = '10000000-0000-4000-a000-000000000001' and direccion = 'salida' and requiere_revision),
  0,
  'La salida con un pase de un solo uso no se marca'
);
select matches(
  (select motivo_revision from public.eventos_acceso where id = '20000000-0000-4000-a000-000000000003'),
  'revocado',
  'Se marca para revisión el uso de un pase revocado'
);
select matches(
  (select motivo_revision from public.eventos_acceso where id = '20000000-0000-4000-a000-000000000004'),
  'vigencia',
  'Se marca para revisión un pase usado fuera de su vigencia'
);
select ok(
  (select requiere_revision and sincronizado_en > now() - interval '1 minute'
     from public.eventos_acceso where id = '20000000-0000-4000-a000-000000000005'),
  'La revisión y la hora de sincronización las pone el servidor, no el celular'
);

-- El guardia no edita eventos.
select pg_temp.como((select guardia from ids));
select throws_ok(
  $$ update public.eventos_acceso set requiere_revision = false
      where id = '20000000-0000-4000-a000-000000000003' $$,
  '42501', null,
  'Guardia: no edita eventos ya registrados'
);
select pg_temp.salir();

-- -----------------------------------------------------------------------------
-- 4. Lo que la garita guarda para trabajar sin conexión
-- -----------------------------------------------------------------------------
select pg_temp.como((select guardia from ids));
create temp table estado as select public.estado_garita() as e;
select pg_temp.salir();

select ok(
  (select e -> 'revocados' ? '10000000-0000-4000-a000-000000000002' from estado),
  'estado_garita: incluye los pases revocados'
);
select ok(
  (select e -> 'usados' ? '10000000-0000-4000-a000-000000000001' from estado),
  'estado_garita: incluye los pases de un solo uso ya usados'
);
select ok(
  (select exists (
     select 1 from jsonb_array_elements(e -> 'esperados') x
      where x ->> 'nombre_visita' = 'Visita de B-12'
   ) from estado),
  'estado_garita: incluye las visitas esperadas'
);
select ok(
  (select not exists (
     select 1 from jsonb_array_elements(e -> 'esperados') x
      where x ->> 'nombre_visita' = 'Visita revocada'
   ) from estado),
  'estado_garita: las visitas revocadas no aparecen como esperadas'
);
select ok(
  (select e::text !~ 'centavos' from estado),
  'estado_garita: no trae ningún monto'
);

select pg_temp.como((select rosa from ids));
select throws_ok(
  $$ select public.estado_garita() $$,
  '42501', null,
  'Residente: no consulta el estado de la garita'
);
select pg_temp.salir();

-- -----------------------------------------------------------------------------
-- 5. La administración cierra las revisiones
-- -----------------------------------------------------------------------------
select pg_temp.como((select administracion from ids), 'aal1');
select throws_ok(
  $$ select public.marcar_evento_revisado('20000000-0000-4000-a000-000000000003', 'Revisado') $$,
  '42501', null,
  'Administración sin MFA: no cierra revisiones'
);
select pg_temp.salir();

select pg_temp.como((select administracion from ids), 'aal2');
select throws_ok(
  $$ select public.marcar_evento_revisado('20000000-0000-4000-a000-000000000003', '  ') $$,
  '22023', null,
  'Cerrar una revisión exige una nota'
);
select lives_ok(
  $$ select public.marcar_evento_revisado('20000000-0000-4000-a000-000000000003',
       'El guardia llamó a la casa y la visita sí estaba autorizada') $$,
  'Administración con MFA: cierra una revisión con nota'
);
select throws_ok(
  $$ select public.marcar_evento_revisado('20000000-0000-4000-a000-000000000003', 'Otra vez') $$,
  '22023', null,
  'No se cierra dos veces la misma revisión'
);
select pg_temp.salir();

select ok(
  (select not requiere_revision and revisado_por = (select administracion from ids)
     from public.eventos_acceso where id = '20000000-0000-4000-a000-000000000003'),
  'La revisión queda con quién la cerró'
);
select ok(
  exists (select 1 from public.bitacora_auditoria
           where entidad = 'eventos_acceso' and entidad_id = '20000000-0000-4000-a000-000000000003'
             and actor_id = (select administracion from ids)),
  'Cerrar la revisión queda en la bitácora'
);

-- -----------------------------------------------------------------------------
-- 6. Al terminar la residencia, el pase de residente deja de valer
-- -----------------------------------------------------------------------------
update public.residencias set fecha_fin = privado.hoy_honduras() - 1
 where perfil_id = (select rosa from ids) and casa_id = (select b14 from ids);
select ok(
  (select revocado_en is not null from public.pases_acceso where id = (select id from pase_rosa)),
  'Al terminar la residencia se revoca el pase de residente'
);
select ok(
  (select revocado_en is null from public.pases_acceso where id = '10000000-0000-4000-a000-000000000001'),
  'Los pases de visita ya emitidos no se tocan'
);

-- -----------------------------------------------------------------------------
-- 7. La clave privada no la lee nadie desde la app
-- -----------------------------------------------------------------------------
select pg_temp.como((select administracion from ids), 'aal2');
select throws_ok(
  $$ select * from public.claves_firma_pases() $$,
  '42501', null,
  'Ni la administración lee la clave privada de los pases'
);
select throws_ok(
  $$ select * from public.guardar_claves_firma_pases(repeat('a', 43), repeat('b', 43)) $$,
  '42501', null,
  'Nadie desde la app reemplaza la clave de firma'
);
select pg_temp.salir();

set local role service_role;
select is(
  (select clave_publica from public.guardar_claves_firma_pases(repeat('a', 43), repeat('b', 43))),
  repeat('a', 43),
  'service_role (la Edge Function): guarda el par la primera vez'
);
select is(
  (select clave_publica from public.guardar_claves_firma_pases(repeat('c', 43), repeat('d', 43))),
  repeat('a', 43),
  'Una segunda llamada no reemplaza el par ya guardado'
);
reset role;
select is(
  (select valor from public.configuracion where clave = 'pases_claves_publicas'),
  jsonb_build_array(repeat('a', 43)),
  'La clave pública queda en la configuración para la garita'
);

select * from finish();
rollback;
