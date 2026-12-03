-- =============================================================================
-- Pruebas del H6: importar el extracto del BAC, conciliación automática y
-- manual, deshacer con motivo, cuadre y cierre de mes.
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

-- Un movimiento del extracto tal como lo manda la app.
create function pg_temp.mov(
  p_referencia text, p_descripcion text, p_debito bigint, p_credito bigint, p_balance bigint,
  p_fecha date default current_date
)
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'fecha', p_fecha, 'referencia', p_referencia, 'codigo', 'TF', 'descripcion', p_descripcion,
    'debito_centavos', p_debito, 'credito_centavos', p_credito, 'balance_centavos', p_balance
  );
$$;

create temp table ids as
select
  (select id from public.casas where codigo = 'B-12') as b12,
  (select id from public.casas where codigo = 'B-14') as b14,
  (select id from public.casas where codigo = 'A-01') as a01,
  '00000000-0000-4000-a000-000000000001'::uuid as administracion,
  '00000000-0000-4000-a000-000000000002'::uuid as presidente,
  '00000000-0000-4000-a000-000000000005'::uuid as rosa,
  repeat('a', 64) as archivo1,
  repeat('b', 64) as archivo2,
  repeat('c', 64) as archivo3;
grant select on ids to authenticated;

create temp table resultados (clave text primary key, valor jsonb);
grant all on resultados to authenticated;

-- Transferencias aprobadas que todavía no tienen respaldo del banco.
insert into public.pagos (casa_id, monto_centavos, metodo, referencia, referencia_banco, estado,
                          enviado_por, revisado_por, revisado_en)
select ids.b14, 45000, 'transferencia', 'B14-PRUEBA', '412000777', 'aprobado',
       ids.rosa, ids.administracion, now()
  from ids;
insert into public.pagos (casa_id, monto_centavos, metodo, referencia, estado,
                          enviado_por, revisado_por, revisado_en)
select ids.b12, 45000, 'transferencia', 'B12-PRUEBA', 'aprobado',
       ids.administracion, ids.administracion, now()
  from ids;
-- Dos pagos con la misma referencia y el mismo monto: ninguno es exacto.
insert into public.pagos (casa_id, monto_centavos, metodo, referencia, referencia_banco, estado,
                          enviado_por, revisado_por, revisado_en)
select c, 30000, 'transferencia', r, '555123', 'aprobado', ids.administracion, ids.administracion, now()
  from ids cross join lateral (values (ids.b12, 'DOBLE-1'), (ids.a01, 'DOBLE-2')) as v (c, r);

create temp table pagos_prueba as
select
  (select id from public.pagos where referencia = 'B14-PRUEBA') as exacto,
  (select id from public.pagos where referencia = 'B12-PRUEBA') as sin_referencia,
  (select id from public.pagos where referencia = 'DOBLE-1') as doble1;
grant select on pagos_prueba to authenticated;

-- =============================================================================
-- Estructura y permisos
-- =============================================================================
select throws_ok(
  $$ insert into public.pagos (casa_id, monto_centavos, metodo, referencia_banco)
     select b14, 100, 'transferencia', '12ab' from ids $$,
  '23514', null,
  'La referencia del banco solo admite dígitos'
);

select pg_temp.como((select rosa from ids));
select throws_ok(
  $$ select public.importar_extracto('x.csv', (select archivo1 from ids), '900112233', 100000, '[]') $$,
  '42501', null,
  'Residente: no puede importar extractos'
);
select is((select count(*)::int from public.conciliaciones), 0, 'Residente: no ve conciliaciones');
select is((select count(*)::int from public.cierres_mes), 0, 'Residente: no ve cierres');
select throws_ok(
  $$ select public.resumen_del_mes(current_date) $$,
  '42501', null,
  'Residente: no ve el cuadre del mes'
);
select pg_temp.salir();

select pg_temp.como((select administracion from ids));
select throws_ok(
  $$ select public.conciliar_pendientes() $$,
  '42501', null,
  'Administración sin MFA: no concilia'
);
select pg_temp.salir();

select pg_temp.como((select administracion from ids), 'aal2');
select throws_ok(
  $$ insert into public.extractos_bancarios (nombre_archivo, hash_archivo) values ('x', 'y') $$,
  '42501', null,
  'Ni la administración escribe extractos sin pasar por la importación'
);
select throws_ok(
  $$ update public.pagos set movimiento_bancario_id = null $$,
  '42501', null,
  'Ni la administración verifica un pago con un UPDATE directo'
);

-- =============================================================================
-- Importar el extracto
-- =============================================================================
select throws_ok(
  $$ select public.importar_extracto('enero.csv', (select archivo1 from ids), '900112233', 100000,
       jsonb_build_array(
         pg_temp.mov('412000777', 'TEF DE:VECINA', 0, 45000, 145000),
         pg_temp.mov('412000888', 'DEP.RAPIBAC', 0, 45000, 999999)
       )) $$,
  '22023', 'Ese archivo no cuadra: los saldos no suman. Descárgalo de nuevo del banco sin modificarlo.',
  'Un extracto cuyos saldos no suman se rechaza entero'
);
select is((select count(*)::int from public.movimientos_bancarios), 0, 'Y no deja nada guardado');

select throws_ok(
  $$ select public.importar_extracto('x.csv', 'no-es-un-hash', '900112233', 100000,
       jsonb_build_array(pg_temp.mov('1', 'X', 0, 100, 100100))) $$,
  '22023', null,
  'La huella del archivo tiene que ser SHA-256'
);

insert into resultados
select 'primera', public.importar_extracto('enero.csv', (select archivo1 from ids), '900112233', 100000,
  jsonb_build_array(
    pg_temp.mov('412000777', 'TEF DE:VECINA', 0, 45000, 145000),
    pg_temp.mov('412000888', 'DEP.RAPIBAC', 0, 45000, 190000),
    pg_temp.mov('000000004', 'SUPERMERCADO', 10000, 0, 180000)
  ));

select is(
  (select valor - 'extracto_id' from resultados where clave = 'primera'),
  '{"movimientos": 3, "nuevos": 3, "repetidos": 0, "depositos_nuevos": 2, "verificados": 1}'::jsonb,
  'La importación cuenta movimientos, depósitos y verificados'
);
select is(
  (select array_agg(monto_centavos order by orden) from public.movimientos_bancarios),
  array[45000::bigint, 45000, -10000],
  'Los créditos se guardan en positivo y los débitos en negativo'
);
select is(
  (select row(cuenta_ultimos4, saldo_inicial_centavos, saldo_final_centavos, movimientos_en_archivo)::text
     from public.extractos_bancarios),
  row('2233', 100000::bigint, 180000::bigint, 3)::text,
  'El extracto guarda la cuenta, los saldos y cuántos movimientos traía'
);
select ok(
  (select movimiento_bancario_id is not null and verificado_banco_en is not null
     from public.pagos where id = (select exacto from pagos_prueba)),
  'Coincidencia exacta (monto y referencia del banco): el pago queda verificado solo'
);
select is(
  (select tipo from public.conciliaciones where pago_id = (select exacto from pagos_prueba)),
  'automatica',
  'Y queda registrada como conciliación automática'
);
select ok(
  (select movimiento_bancario_id is null from public.pagos where id = (select sin_referencia from pagos_prueba)),
  'Sin la referencia del banco no se verifica solo'
);

select throws_ok(
  $$ select public.importar_extracto('enero-copia.csv', (select archivo1 from ids), '900112233', 100000,
       jsonb_build_array(pg_temp.mov('412000777', 'TEF DE:VECINA', 0, 45000, 145000))) $$,
  '22023', 'Ese archivo ya se había importado.',
  'El mismo archivo no se importa dos veces'
);

-- Una descarga que se solapa con la anterior y trae un depósito nuevo.
insert into resultados
select 'segunda', public.importar_extracto('enero-2.csv', (select archivo2 from ids), '900112233', 100000,
  jsonb_build_array(
    pg_temp.mov('412000777', 'TEF DE:VECINA', 0, 45000, 145000),
    pg_temp.mov('412000888', 'DEP.RAPIBAC', 0, 45000, 190000),
    pg_temp.mov('000000004', 'SUPERMERCADO', 10000, 0, 180000),
    pg_temp.mov('555123', 'TEF DE:OTRA', 0, 30000, 210000)
  ));
select is(
  (select valor - 'extracto_id' from resultados where clave = 'segunda'),
  '{"movimientos": 4, "nuevos": 1, "repetidos": 3, "depositos_nuevos": 1, "verificados": 0}'::jsonb,
  'Lo repetido entre dos descargas no se duplica'
);
select is(
  (select count(*)::int from public.pagos
    where referencia in ('DOBLE-1', 'DOBLE-2') and movimiento_bancario_id is not null),
  0,
  'Dos pagos que podrían ser el mismo depósito: ninguno se verifica solo'
);

-- La cuenta de cobro, cuando se configura.
select pg_temp.salir();
update public.configuracion set valor = '"1234"' where clave = 'cuenta_cobro_ultimos_cuatro';
select pg_temp.como((select administracion from ids), 'aal2');
select throws_ok(
  $$ select public.importar_extracto('otra.csv', (select archivo3 from ids), '900112233', 0,
       jsonb_build_array(pg_temp.mov('1', 'X', 0, 100, 100))) $$,
  '22023', 'Ese extracto no es de la cuenta de cobro del patronato. Revisa que sea la cuenta correcta.',
  'Un extracto de otra cuenta se rechaza'
);
select pg_temp.salir();
update public.configuracion set valor = 'null' where clave = 'cuenta_cobro_ultimos_cuatro';
select pg_temp.como((select administracion from ids), 'aal2');

-- =============================================================================
-- Sugerencias y verificación manual
-- =============================================================================
select results_eq(
  $$ select s.pago_id, m.referencia, s.misma_referencia
       from public.sugerencias_conciliacion() s
       join public.movimientos_bancarios m on m.id = s.movimiento_id
      order by m.referencia, s.pago_id $$,
  $$ select * from (values
       ((select sin_referencia from pagos_prueba), '412000888'::text, false),
       ((select id from public.pagos where referencia = 'DOBLE-1'), '555123'::text, true),
       ((select id from public.pagos where referencia = 'DOBLE-2'), '555123'::text, true)
     ) v order by 2, 1 $$,
  'Sugerencias: mismo monto y fechas cercanas, sin confirmar'
);

select throws_ok(
  $$ select public.verificar_con_movimiento(
       (select sin_referencia from pagos_prueba),
       (select id from public.movimientos_bancarios where referencia = '555123')) $$,
  '22023', 'El monto del depósito no coincide con el del pago.',
  'No se verifica con un depósito de otro monto'
);
select throws_ok(
  $$ select public.verificar_con_movimiento(
       (select sin_referencia from pagos_prueba),
       (select id from public.movimientos_bancarios where referencia = '412000777')) $$,
  '22023', 'Ese depósito ya respalda otro pago.',
  'Un depósito respalda un solo pago'
);
select throws_ok(
  $$ select public.verificar_con_movimiento(
       (select sin_referencia from pagos_prueba),
       (select id from public.movimientos_bancarios where referencia = '000000004')) $$,
  '22023', 'Ese movimiento no es un depósito.',
  'Un débito no respalda ningún pago'
);
select lives_ok(
  $$ select public.verificar_con_movimiento(
       (select sin_referencia from pagos_prueba),
       (select id from public.movimientos_bancarios where referencia = '412000888')) $$,
  'La administración confirma una sugerencia'
);
select is(
  (select tipo from public.conciliaciones where pago_id = (select sin_referencia from pagos_prueba)),
  'manual',
  'Y queda registrada como conciliación manual'
);
select lives_ok(
  $$ select public.verificar_con_movimiento(
       (select doble1 from pagos_prueba),
       (select id from public.movimientos_bancarios where referencia = '555123')) $$,
  'Entre dos opciones, una persona elige'
);
select is(
  (select count(*)::int from public.sugerencias_conciliacion()),
  0,
  'Un depósito ya usado deja de sugerirse'
);

-- =============================================================================
-- Deshacer una verificación
-- =============================================================================
select throws_ok(
  $$ select public.deshacer_verificacion((select exacto from pagos_prueba), '  ') $$,
  '22023', 'Escribe el motivo.',
  'Deshacer pide motivo'
);
select lives_ok(
  $$ select public.deshacer_verificacion((select exacto from pagos_prueba), 'El depósito era de otra casa') $$,
  'Deshacer con motivo'
);
select is(
  (select row(p.movimiento_bancario_id is null, c.motivo_deshacer, c.deshecha_por)::text
     from public.pagos p
     join public.conciliaciones c on c.pago_id = p.id
    where p.id = (select exacto from pagos_prueba)),
  row(true, 'El depósito era de otra casa', (select administracion from ids))::text,
  'El pago vuelve a estar sin respaldo y la conciliación se conserva con su motivo'
);
select is(
  public.conciliar_pendientes(),
  0,
  'Lo que una persona deshizo no se vuelve a unir solo'
);
select throws_ok(
  $$ select public.deshacer_verificacion((select exacto from pagos_prueba), 'otra vez') $$,
  '22023', 'Ese pago no está verificado con el banco.',
  'No se deshace lo que no está verificado'
);

-- =============================================================================
-- Cuadre y cierre del mes
-- =============================================================================
select pg_temp.salir();
select pg_temp.como((select presidente from ids), 'aal2');
select is(
  (select (public.resumen_del_mes('2026-10-15') -> 'cargos' ->> 'cargado_centavos') is not null),
  true,
  'La Junta ve el cuadre del mes'
);
select throws_ok(
  $$ select public.cerrar_mes('2026-10-01') $$,
  '42501', null,
  'La Junta no cierra meses'
);
select pg_temp.salir();

select pg_temp.como((select administracion from ids), 'aal2');
select throws_ok(
  $$ select public.cerrar_mes(current_date) $$,
  '22023', 'Solo se cierra un mes que ya terminó.',
  'No se cierra el mes en curso'
);
select lives_ok(
  $$ insert into resultados select 'cierre', public.cerrar_mes('2026-10-20') $$,
  'La administración cierra octubre'
);
select is(
  (select resumen from public.cierres_mes where periodo = '2026-10-01'),
  (select valor from resultados where clave = 'cierre'),
  'El cierre guarda el cuadre que devolvió'
);
select ok(
  (select (valor -> 'cargos' ->> 'cobrado_centavos')::int > 0
      and (valor -> 'cargos' ->> 'pendiente_centavos')::int > 0
     from resultados where clave = 'cierre'),
  'El cuadre separa lo cobrado de lo pendiente'
);
select throws_ok(
  $$ select public.cerrar_mes('2026-10-01') $$,
  '22023', 'El mes de octubre de 2026 ya estaba cerrado.',
  'Un mes no se cierra dos veces'
);

select throws_ok(
  $$ select public.anular_cargo(
       (select id from public.cargos where casa_id = (select b12 from ids) and periodo = '2026-10-01' limit 1),
       'Prueba') $$,
  '22023',
  'El mes de octubre de 2026 ya está cerrado. Las correcciones se hacen como ajuste en el mes siguiente.',
  'Mes cerrado: no se anulan sus cargos'
);
select throws_ok(
  $$ select public.anular_pago(
       (select id from public.pagos where referencia = 'B14-2026-10'), 'Prueba') $$,
  '22023', null,
  'Mes cerrado: no se anulan los pagos que se recibieron en él'
);
select throws_ok(
  $$ select public.generar_cargos_del_mes('2026-10-01') $$,
  '22023', null,
  'Mes cerrado: no se le generan cargos'
);
select lives_ok(
  $$ select public.registrar_efectivo((select b12 from ids), 45000) $$,
  'Mes cerrado: sí se puede pagar su deuda'
);
select is(
  (select array_agg(distinct estado::text) from public.cargos
    where casa_id = (select b12 from ids) and periodo = '2026-10-01'),
  array['pagado'],
  'Y los cargos de octubre quedan pagados'
);
select pg_temp.salir();

select throws_ok(
  $$ update public.cierres_mes set resumen = '{}' $$,
  '22023', 'Un mes cerrado no se modifica.',
  'Ni el dueño de la base edita un cierre'
);

select * from finish();
rollback;
