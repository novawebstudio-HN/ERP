-- =============================================================================
-- Pruebas de permisos (RLS) por rol, con los usuarios de supabase/seed.sql.
-- Se ejecutan con: npm run supabase:pruebas
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Entra a la base "como" un usuario, igual que lo haría la app con su sesión.
-- aal = 'aal2' significa que la sesión pasó por MFA.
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

-- Ids de apoyo (se leen antes de cambiar de rol).
create temp table ids as
select
  (select id from public.casas where codigo = 'A-01') as a01,
  (select id from public.casas where codigo = 'B-12') as b12,
  (select id from public.casas where codigo = 'B-14') as b14,
  '00000000-0000-4000-a000-000000000001'::uuid as administracion,
  '00000000-0000-4000-a000-000000000002'::uuid as presidente,
  '00000000-0000-4000-a000-000000000005'::uuid as rosa,
  '00000000-0000-4000-a000-000000000006'::uuid as ivan,
  '00000000-0000-4000-a000-000000000007'::uuid as elena,
  '00000000-0000-4000-a000-000000000008'::uuid as guardia,
  '00000000-0000-4000-a000-000000000009'::uuid as otro_guardia;
grant select on ids to authenticated;

-- Una regla de descuento para probar las firmas de la Junta.
insert into public.reglas_descuento (
  nombre, tipo, porcentaje, alcance, valido_desde, estado, creado_por
) values (
  'Descuento de prueba', 'porcentaje', 10, 'todas', '2026-12-01', 'firmas_pendientes',
  '00000000-0000-4000-a000-000000000001'
);

-- =============================================================================
-- Residente (Rosa, propietaria de B-14)
-- =============================================================================
select pg_temp.como((select rosa from ids));

select results_eq(
  $$ select codigo from public.casas $$,
  $$ values ('B-14'::text) $$,
  'Residente: solo ve su casa'
);
select is(
  (select count(*)::int from public.cargos where casa_id <> (select b14 from ids)),
  0,
  'Residente: no ve cargos de otras casas'
);
select is(
  (select count(*)::int from public.cargos),
  6,
  'Residente: ve los cargos de su casa'
);
select is(
  (select count(*)::int from public.pagos where casa_id <> (select b14 from ids)),
  0,
  'Residente: no ve pagos de otras casas'
);
select is(
  (select count(*)::int from public.perfiles p
    where p.id <> (select rosa from ids)
      and not exists (
        select 1 from public.residencias r
         where r.perfil_id = p.id and r.casa_id = (select b14 from ids) and r.fecha_fin is null
      )),
  0,
  'Residente: no ve datos personales de otras casas'
);
select is(
  (select count(*)::int from public.estado_cuenta_casas),
  1,
  'Residente: el estado de cuenta solo muestra su casa'
);
select is(
  (select count(*)::int from public.bitacora_auditoria),
  0,
  'Residente: no ve la bitácora'
);
select lives_ok(
  $$ insert into public.pagos (casa_id, monto_centavos, metodo, referencia, enviado_por)
     values ((select b14 from ids), 15000, 'transferencia', 'B14-2026-12', (select rosa from ids)) $$,
  'Residente: puede reportar una transferencia de su casa'
);
select throws_ok(
  $$ insert into public.pagos (casa_id, monto_centavos, metodo, enviado_por)
     values ((select b12 from ids), 15000, 'transferencia', (select rosa from ids)) $$,
  '42501', null,
  'Residente: no puede reportar un pago de otra casa'
);
select throws_ok(
  $$ insert into public.pagos (casa_id, monto_centavos, metodo, estado, enviado_por)
     values ((select b14 from ids), 15000, 'transferencia', 'aprobado', (select rosa from ids)) $$,
  '42501', null,
  'Residente: no puede crear un pago ya aprobado'
);
select throws_ok(
  $$ insert into public.pagos (casa_id, monto_centavos, metodo, enviado_por)
     values ((select b14 from ids), 15000, 'efectivo_oficina', (select rosa from ids)) $$,
  '42501', null,
  'Residente: no puede registrar efectivo en oficina'
);
-- RLS no da error al intentar modificar: simplemente no cambia ninguna fila.
update public.pagos set referencia = 'alterada' where casa_id = (select b14 from ids);
select is(
  (select count(*)::int from public.pagos where referencia = 'alterada'),
  0,
  'Residente: no puede modificar pagos'
);
select throws_ok(
  $$ select * from public.directorio_garita() $$,
  '42501', null,
  'Residente: no puede usar el directorio de la garita'
);
select is(public.puede_administrar(), false, 'Residente: no puede invitar personas');
select throws_ok(
  $$ delete from public.pagos where casa_id = (select b14 from ids) $$,
  '42501', null,
  'Residente: no puede borrar'
);
reset role;

-- =============================================================================
-- Inquilino actual (Iván, B-12) y ex inquilina (Elena, salió de B-12)
-- =============================================================================
select pg_temp.como((select ivan from ids));
select results_eq(
  $$ select codigo from public.casas $$,
  $$ values ('B-12'::text) $$,
  'Inquilino actual: ve su casa'
);
select is(
  (select count(*)::int from public.perfiles where id = (select elena from ids)),
  0,
  'Inquilino actual: no ve los datos de la inquilina anterior'
);
reset role;

select pg_temp.como((select elena from ids));
select is((select count(*)::int from public.casas), 0, 'Ex inquilina: ya no ve la casa');
select is((select count(*)::int from public.cargos), 0, 'Ex inquilina: ya no ve los cargos');
select is((select count(*)::int from public.pagos), 0, 'Ex inquilina: ya no ve los pagos');
select throws_ok(
  $$ insert into public.pagos (casa_id, monto_centavos, metodo, enviado_por)
     values ((select b12 from ids), 15000, 'transferencia', (select elena from ids)) $$,
  '42501', null,
  'Ex inquilina: no puede reportar pagos de la casa donde ya no vive'
);
reset role;

-- =============================================================================
-- Guardia: ve casas y pases, pero NINGÚN monto
-- =============================================================================
select pg_temp.como((select guardia from ids));

select is((select count(*)::int from public.casas), 12, 'Guardia: ve todas las casas');
select is((select count(*)::int from public.cargos), 0, 'Guardia: no ve cargos');
select is((select count(*)::int from public.pagos), 0, 'Guardia: no ve pagos');
select is((select count(*)::int from public.conceptos_cobro), 0, 'Guardia: no ve montos de conceptos');
select is((select count(*)::int from public.asignaciones_pago), 0, 'Guardia: no ve asignaciones');
select is((select count(*)::int from public.recibos_oficina), 0, 'Guardia: no ve recibos');
select is((select count(*)::int from public.movimientos_bancarios), 0, 'Guardia: no ve el banco');
select is((select count(*)::int from public.saldos_cargos), 0, 'Guardia: no ve saldos');
select is((select count(*)::int from public.estado_cuenta_casas), 0, 'Guardia: no ve la mora');
select is((select count(*)::int from public.bitacora_auditoria), 0, 'Guardia: no ve la bitácora');
select is(
  (select count(*)::int from public.perfiles),
  1,
  'Guardia: no lee perfiles (ni teléfonos ni correos) de los residentes'
);
select is(
  (select count(*)::int from public.pases_acceso),
  1,
  'Guardia: ve los pases de acceso'
);
select results_eq(
  $$ select contacto_principal, placas from public.directorio_garita() where codigo = 'B-14' $$,
  $$ values ('Rosa Residente (prueba)'::text, array['HAB1234']::text[]) $$,
  'Guardia: el directorio muestra contacto principal y placas'
);
select lives_ok(
  $$ insert into public.eventos_acceso (casa_id, direccion, guardia_id, ocurrido_en)
     values ((select b14 from ids), 'entrada', (select guardia from ids), now()) $$,
  'Guardia: registra una entrada'
);
select throws_ok(
  $$ insert into public.eventos_acceso (casa_id, direccion, guardia_id, ocurrido_en)
     values ((select b14 from ids), 'entrada', (select otro_guardia from ids), now()) $$,
  '42501', null,
  'Guardia: no puede registrar eventos a nombre de otro guardia'
);
select throws_ok(
  $$ insert into public.pagos (casa_id, monto_centavos, metodo, enviado_por)
     values ((select b14 from ids), 15000, 'efectivo_oficina', (select guardia from ids)) $$,
  '42501', null,
  'Guardia: no puede registrar pagos'
);
reset role;

-- =============================================================================
-- Administración: sin MFA no ve nada administrativo
-- =============================================================================
select pg_temp.como((select administracion from ids), 'aal1');
select is((select count(*)::int from public.casas), 0, 'Administración sin MFA: no ve casas');
select is((select count(*)::int from public.pagos), 0, 'Administración sin MFA: no ve pagos');
select is(
  (select count(*)::int from public.bitacora_auditoria),
  0,
  'Administración sin MFA: no ve la bitácora'
);
select throws_ok(
  $$ insert into public.casas (codigo) values ('C-01') $$,
  '42501', null,
  'Administración sin MFA: no puede crear casas'
);
select is(public.puede_administrar(), false, 'Administración sin MFA: no puede invitar personas');
reset role;

select pg_temp.como((select administracion from ids), 'aal2');
select is((select count(*)::int from public.casas), 12, 'Administración con MFA: ve todas las casas');
select is(public.puede_administrar(), true, 'Administración con MFA: puede invitar personas');
select ok((select count(*) from public.pagos) >= 4, 'Administración con MFA: ve todos los pagos');
select ok(
  (select count(*) from public.bitacora_auditoria) > 0,
  'Administración con MFA: ve la bitácora'
);
select lives_ok(
  $$ insert into public.casas (codigo, bloque) values ('C-01', 'C') $$,
  'Administración con MFA: crea una casa'
);
select lives_ok(
  $$ update public.pagos set estado = 'aprobado', revisado_por = (select administracion from ids),
            revisado_en = now()
      where referencia = 'B14-2026-12' and estado = 'en_revision' $$,
  'Administración con MFA: aprueba un pago'
);
select throws_ok(
  $$ delete from public.casas where codigo = 'C-01' $$,
  '42501', null,
  'Administración con MFA: tampoco puede borrar'
);
select throws_ok(
  $$ insert into public.bitacora_auditoria (accion, entidad) values ('insertar', 'falsa') $$,
  '42501', null,
  'Administración con MFA: no puede escribir en la bitácora'
);
reset role;

-- =============================================================================
-- Junta (presidente, que también es residente de A-01)
-- =============================================================================
select pg_temp.como((select presidente from ids), 'aal1');
select results_eq(
  $$ select distinct casa_id from public.pagos $$,
  $$ select a01 from ids $$,
  'Junta sin MFA: solo ve los pagos de su propia casa, como residente'
);
reset role;

select pg_temp.como((select presidente from ids), 'aal2');
select ok(
  (select count(distinct casa_id) from public.pagos) > 1,
  'Junta con MFA: ve los pagos de todas las casas'
);
select throws_ok(
  $$ insert into public.casas (codigo) values ('C-02') $$,
  '42501', null,
  'Junta: no puede crear casas (eso es de la administración)'
);
select throws_ok(
  $$ insert into public.firmas_descuento (regla_id, cargo_junta, perfil_id, decision)
     select id, 'tesorero', (select presidente from ids), 'aprobar'
       from public.reglas_descuento where nombre = 'Descuento de prueba' $$,
  '42501', null,
  'Junta: no puede firmar con un cargo que no es el suyo'
);
select lives_ok(
  $$ insert into public.firmas_descuento (regla_id, cargo_junta, perfil_id, decision)
     select id, 'presidente', (select presidente from ids), 'aprobar'
       from public.reglas_descuento where nombre = 'Descuento de prueba' $$,
  'Junta: firma con su propio cargo'
);
reset role;

select * from finish();
rollback;
