-- =============================================================================
-- Pruebas del H4 (descuentos con multifirma): una regla NO se activa sin las
-- 3 firmas, un rechazo la detiene, una regla activa no se edita, y el
-- descuento se aplica a los cargos (nunca más de lo que deben).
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

-- Firma como un miembro de la Junta (con MFA) y vuelve al rol de prueba.
create function pg_temp.firmar(
  p_usuario uuid,
  p_cargo public.cargo_junta,
  p_decision public.decision_firma,
  p_regla text,
  p_comentario text default null
)
returns void
language plpgsql
as $$
begin
  perform pg_temp.como(p_usuario, 'aal2');
  insert into public.firmas_descuento (regla_id, cargo_junta, perfil_id, decision, comentario)
  select id, p_cargo, p_usuario, p_decision, p_comentario
    from public.reglas_descuento where nombre = p_regla;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create function pg_temp.estado(p_regla text)
returns text
language sql
as $$ select estado::text from public.reglas_descuento where nombre = p_regla $$;

insert into public.casas (codigo, bloque) values ('Z-02', 'Z');

create temp table ids as
select
  '00000000-0000-4000-a000-000000000001'::uuid as administracion,
  '00000000-0000-4000-a000-000000000002'::uuid as presidente,
  '00000000-0000-4000-a000-000000000003'::uuid as secretaria,
  '00000000-0000-4000-a000-000000000004'::uuid as tesorero,
  '00000000-0000-4000-a000-000000000006'::uuid as ivan,
  (select id from public.casas where codigo = 'B-12') as b12,
  (select id from public.casas where codigo = 'A-01') as a01,
  (select id from public.casas where codigo = 'Z-02') as z02;
grant select on ids to authenticated;

-- =============================================================================
-- Borrador
-- =============================================================================
select pg_temp.como((select administracion from ids), 'aal2');
select lives_ok(
  $$ insert into public.reglas_descuento (nombre, tipo, porcentaje, alcance, valido_desde, valido_hasta, creado_por)
     values ('Diez por ciento diciembre', 'porcentaje', 10, 'todas', '2026-12-01', '2026-12-31',
             (select administracion from ids)) $$,
  'Administración: crea una regla en borrador'
);
select throws_ok(
  $$ insert into public.reglas_descuento (nombre, tipo, porcentaje, alcance, valido_desde, estado, creado_por)
     values ('Atajo', 'porcentaje', 50, 'todas', '2026-12-01', 'activa', (select administracion from ids)) $$,
  '42501', null,
  'Administración: no puede crear una regla ya activa'
);
select lives_ok(
  $$ update public.reglas_descuento set descripcion = 'Por las fiestas'
      where nombre = 'Diez por ciento diciembre' $$,
  'Administración: edita un borrador'
);
select throws_ok(
  $$ update public.reglas_descuento set estado = 'activa' where nombre = 'Diez por ciento diciembre' $$,
  '42501', null,
  'Administración: no puede activar una regla con UPDATE'
);
reset role;

create temp table regla_dic as
select id from public.reglas_descuento where nombre = 'Diez por ciento diciembre';
grant select on regla_dic to authenticated;

select throws_ok(
  $$ select pg_temp.firmar((select presidente from ids), 'presidente', 'aprobar', 'Diez por ciento diciembre') $$,
  '22023', null,
  'Junta: no puede firmar un borrador'
);

select pg_temp.como((select presidente from ids), 'aal2');
select throws_ok(
  $$ select public.enviar_regla_a_firmas((select id from public.reglas_descuento where nombre = 'Diez por ciento diciembre')) $$,
  '42501', null,
  'Junta: no envía reglas a firmas'
);
reset role;

select pg_temp.como((select administracion from ids), 'aal2');
select lives_ok(
  $$ select public.enviar_regla_a_firmas((select id from public.reglas_descuento where nombre = 'Diez por ciento diciembre')) $$,
  'Administración: envía la regla a firmas'
);
select is(pg_temp.estado('Diez por ciento diciembre'), 'firmas_pendientes', 'Queda esperando firmas');
update public.reglas_descuento set porcentaje = 90 where nombre = 'Diez por ciento diciembre';
select is(
  (select porcentaje from public.reglas_descuento where nombre = 'Diez por ciento diciembre'),
  10.00::numeric(5, 2),
  'Una regla enviada a firmas ya no se edita'
);
select throws_ok(
  $$ insert into public.firmas_descuento (regla_id, cargo_junta, perfil_id, decision)
     select id, 'presidente', (select administracion from ids), 'aprobar'
       from public.reglas_descuento where nombre = 'Diez por ciento diciembre' $$,
  '42501', null,
  'Administración: no puede firmar por la Junta'
);
reset role;

-- =============================================================================
-- Firmas: no se activa sin las 3
-- =============================================================================
select throws_ok(
  $$ select pg_temp.firmar((select presidente from ids), 'tesorero', 'aprobar', 'Diez por ciento diciembre') $$,
  '42501', null,
  'Presidente: no puede firmar como tesorero'
);
select pg_temp.como((select presidente from ids), 'aal1');
select throws_ok(
  $$ insert into public.firmas_descuento (regla_id, cargo_junta, perfil_id, decision)
     values ((select id from regla_dic), 'presidente', (select presidente from ids), 'aprobar') $$,
  '42501', null,
  'Junta sin MFA: no puede firmar'
);
reset role;

select lives_ok(
  $$ select pg_temp.firmar((select presidente from ids), 'presidente', 'aprobar', 'Diez por ciento diciembre') $$,
  'Presidente: aprueba'
);
select is(pg_temp.estado('Diez por ciento diciembre'), 'firmas_pendientes', 'Con 1 firma no se activa');
select throws_ok(
  $$ select pg_temp.firmar((select presidente from ids), 'presidente', 'aprobar', 'Diez por ciento diciembre') $$,
  '23505', null,
  'Presidente: no puede firmar dos veces'
);
select lives_ok(
  $$ select pg_temp.firmar((select secretaria from ids), 'secretario', 'aprobar', 'Diez por ciento diciembre') $$,
  'Secretaria: aprueba'
);
select is(pg_temp.estado('Diez por ciento diciembre'), 'firmas_pendientes', 'Con 2 firmas no se activa');
select is(
  (select count(*)::int from public.descuentos_aplicados),
  0,
  'Sin las 3 firmas no se aplica ningún descuento'
);
select lives_ok(
  $$ select pg_temp.firmar((select tesorero from ids), 'tesorero', 'aprobar', 'Diez por ciento diciembre') $$,
  'Tesorero: aprueba'
);
select is(pg_temp.estado('Diez por ciento diciembre'), 'activa', 'Con las 3 firmas se activa');

-- Aplicación del descuento
select is(
  (select sum(saldo_centavos)::int from public.saldos_cargos
    where casa_id = (select b12 from ids) and periodo = '2026-12-01'),
  40500,
  'B-12: diciembre baja 10 % (45000 → 40500)'
);
select is(
  (select sum(saldo_centavos)::int from public.saldos_cargos
    where casa_id = (select b12 from ids) and periodo = '2026-11-01'),
  45000,
  'B-12: noviembre no cambia (fuera de la vigencia)'
);
select is(
  (select count(*)::int from public.descuentos_aplicados d
     join public.cargos c on c.id = d.cargo_id where c.casa_id = (select a01 from ids)),
  0,
  'A-01: un cargo ya pagado no recibe descuento (no devuelve dinero)'
);
select throws_ok(
  $$ select pg_temp.firmar((select tesorero from ids), 'tesorero', 'rechazar', 'Diez por ciento diciembre', 'tarde') $$,
  '22023', null,
  'Una regla activa ya no recibe firmas'
);

select pg_temp.como((select administracion from ids), 'aal2');
update public.reglas_descuento set porcentaje = 50 where nombre = 'Diez por ciento diciembre';
select is(
  (select porcentaje from public.reglas_descuento where nombre = 'Diez por ciento diciembre'),
  10.00::numeric(5, 2),
  'Una regla activa no se edita'
);
select throws_ok(
  $$ insert into public.descuentos_aplicados (regla_id, cargo_id, monto_centavos)
     select r.id, c.id, 100 from public.reglas_descuento r, public.cargos c limit 1 $$,
  '42501', null,
  'Administración: no aplica descuentos a mano'
);

-- Un mes nuevo de una casa nueva: el descuento se aplica al generar.
select is(public.generar_cargos_del_mes('2026-12-01'), 2, 'Genera los cargos de la casa nueva');
select is(
  (select pendiente_centavos from public.estado_cuenta_casas where casa_id = (select z02 from ids)),
  40500,
  'Los cargos nuevos ya salen con el descuento activo'
);
reset role;

-- La residencia ve el descuento en su casa, pero no las reglas internas.
select pg_temp.como((select ivan from ids));
select ok(
  (select count(*) from public.descuentos_aplicados) > 0,
  'Residente: ve los descuentos aplicados a su casa'
);
select is((select count(*)::int from public.reglas_descuento), 0, 'Residente: no ve las reglas');
reset role;

-- =============================================================================
-- Un rechazo la detiene
-- =============================================================================
select pg_temp.como((select administracion from ids), 'aal2');
insert into public.reglas_descuento (nombre, tipo, monto_centavos, alcance, valido_desde, creado_por)
values ('Ayuda B-12', 'monto_fijo', 5000, 'casas', '2026-12-01', (select administracion from ids));
select throws_ok(
  $$ select public.enviar_regla_a_firmas((select id from public.reglas_descuento where nombre = 'Ayuda B-12')) $$,
  '22023', null,
  'Una regla por casas necesita al menos una casa'
);
insert into public.reglas_descuento_casas (regla_id, casa_id)
select id, (select b12 from ids) from public.reglas_descuento where nombre = 'Ayuda B-12';
select public.enviar_regla_a_firmas((select id from public.reglas_descuento where nombre = 'Ayuda B-12'));
select throws_ok(
  $$ insert into public.reglas_descuento_casas (regla_id, casa_id)
     select id, (select a01 from ids) from public.reglas_descuento where nombre = 'Ayuda B-12' $$,
  '42501', null,
  'No se agregan casas a una regla enviada a firmas'
);
reset role;

select lives_ok(
  $$ select pg_temp.firmar((select presidente from ids), 'presidente', 'aprobar', 'Ayuda B-12') $$,
  'Presidente: aprueba la ayuda'
);
select throws_ok(
  $$ select pg_temp.firmar((select secretaria from ids), 'secretario', 'rechazar', 'Ayuda B-12') $$,
  '23514', null,
  'Rechazar exige comentario'
);
select lives_ok(
  $$ select pg_temp.firmar((select secretaria from ids), 'secretario', 'rechazar', 'Ayuda B-12', 'No hay presupuesto') $$,
  'Secretaria: rechaza con comentario'
);
select is(pg_temp.estado('Ayuda B-12'), 'rechazada', 'Un solo rechazo la pasa a rechazada');
select throws_ok(
  $$ select pg_temp.firmar((select tesorero from ids), 'tesorero', 'aprobar', 'Ayuda B-12') $$,
  '22023', null,
  'Una regla rechazada ya no recibe firmas'
);
select is(
  (select count(*)::int from public.descuentos_aplicados d
     join public.reglas_descuento r on r.id = d.regla_id where r.nombre = 'Ayuda B-12'),
  0,
  'Una regla rechazada no aplica descuentos'
);

-- =============================================================================
-- Vencimiento
-- =============================================================================
insert into public.reglas_descuento (nombre, tipo, porcentaje, alcance, valido_desde, valido_hasta, estado, creado_por)
values ('Octubre', 'porcentaje', 5, 'todas', '2026-10-01', '2026-10-31', 'firmas_pendientes',
        (select administracion from ids));
select pg_temp.firmar((select presidente from ids), 'presidente', 'aprobar', 'Octubre');
select pg_temp.firmar((select secretaria from ids), 'secretario', 'aprobar', 'Octubre');
select pg_temp.firmar((select tesorero from ids), 'tesorero', 'aprobar', 'Octubre');
select ok(public.vencer_reglas_descuento() >= 1, 'La tarea diaria vence las reglas pasadas');
select is(pg_temp.estado('Octubre'), 'vencida', 'La regla de octubre queda vencida');
select is(
  (select count(*)::int from cron.job where jobname = 'vencer-reglas-descuento'),
  1,
  'La tarea diaria de vencimiento está programada'
);

select * from finish();
rollback;
