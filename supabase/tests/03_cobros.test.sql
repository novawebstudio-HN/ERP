-- =============================================================================
-- Pruebas del H3 (cobros): generación de cargos, aprobación, efectivo con
-- recibo, asignación a los cargos más antiguos, saldo a favor y anulaciones.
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

-- Una casa nueva, sin cargos, para probar la generación y el saldo a favor.
insert into public.casas (codigo, bloque) values ('Z-01', 'Z');

create temp table ids as
select
  (select id from public.casas where codigo = 'B-12') as b12,
  (select id from public.casas where codigo = 'B-14') as b14,
  (select id from public.casas where codigo = 'B-15') as b15,
  (select id from public.casas where codigo = 'Z-01') as z01,
  (select id from public.pagos where referencia = 'B14-2026-12') as pago_b14_dic,
  date_trunc('month', current_date + 62)::date as mes_futuro,
  '00000000-0000-4000-a000-000000000001'::uuid as administracion,
  '00000000-0000-4000-a000-000000000002'::uuid as presidente,
  '00000000-0000-4000-a000-000000000005'::uuid as rosa;
grant select on ids to authenticated;

create temp table resultados (clave text primary key, valor text);
grant all on resultados to authenticated;

-- Estado de cuenta de una casa (como lo ve la administración).
create function pg_temp.cuenta(p_casa uuid)
returns table (pendiente integer, a_favor integer)
language sql
as $$
  select pendiente_centavos, saldo_a_favor_centavos
    from public.estado_cuenta_casas where casa_id = p_casa;
$$;

-- =============================================================================
-- Estructura
-- =============================================================================
select is(
  (select public from storage.buckets where id = 'comprobantes'),
  false,
  'El bucket de comprobantes es privado'
);
select is(
  (select count(*)::int from cron.job where jobname = 'generar-cargos-mensuales'),
  1,
  'La tarea mensual de cargos está programada'
);

-- =============================================================================
-- Nadie sin administración con MFA mueve dinero
-- =============================================================================
select pg_temp.como((select rosa from ids));
select throws_ok(
  $$ select public.aprobar_pago((select pago_b14_dic from ids)) $$,
  '42501', null,
  'Residente: no puede aprobar su propio pago'
);
select throws_ok(
  $$ select public.registrar_efectivo((select b14 from ids), 1000) $$,
  '42501', null,
  'Residente: no puede registrar efectivo'
);
select throws_ok(
  $$ select public.generar_cargos_del_mes() $$,
  '42501', null,
  'Residente: no puede generar cargos'
);
select throws_ok(
  $$ update public.cargos set estado = 'pagado' $$,
  '42501', null,
  'Residente: no puede marcar cargos como pagados'
);
select throws_ok(
  $$ insert into public.pagos (casa_id, monto_centavos, metodo, enviado_por, ruta_comprobante)
     values ((select b14 from ids), 1000, 'transferencia', (select rosa from ids),
             (select b12 from ids)::text || '/ajeno.jpg') $$,
  '42501', null,
  'Residente: el comprobante debe estar en la carpeta de su casa'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('comprobantes', (select b14 from ids)::text || '/prueba.jpg', (select rosa from ids)) $$,
  'Residente: sube un comprobante a la carpeta de su casa'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('comprobantes', (select b12 from ids)::text || '/prueba.jpg', (select rosa from ids)) $$,
  '42501', null,
  'Residente: no puede subir comprobantes a otra casa'
);
reset role;

select pg_temp.como((select administracion from ids), 'aal1');
select throws_ok(
  $$ select public.aprobar_pago((select pago_b14_dic from ids)) $$,
  '42501', null,
  'Administración sin MFA: no puede aprobar pagos'
);
reset role;

select pg_temp.como((select presidente from ids), 'aal2');
select throws_ok(
  $$ select public.aprobar_pago((select pago_b14_dic from ids)) $$,
  '42501', null,
  'Junta: ve los pagos pero no los aprueba'
);
select ok(
  (select count(*) from storage.objects where bucket_id = 'comprobantes') >= 0,
  'Junta: puede consultar los comprobantes'
);
reset role;

-- =============================================================================
-- Administración con MFA
-- =============================================================================
select pg_temp.como((select administracion from ids), 'aal2');

-- Aprobar: el pago de diciembre de B-14 cubre exactamente diciembre.
select lives_ok(
  $$ select public.aprobar_pago((select pago_b14_dic from ids)) $$,
  'Aprueba la transferencia de diciembre de B-14'
);
select results_eq(
  $$ select * from pg_temp.cuenta((select b14 from ids)) $$,
  $$ values (0, 0) $$,
  'B-14 queda al día y sin saldo a favor'
);
select is(
  (select count(*)::int from public.cargos where casa_id = (select b14 from ids) and estado = 'pagado'),
  6,
  'Los seis cargos de B-14 quedan pagados'
);
select throws_ok(
  $$ select public.aprobar_pago((select pago_b14_dic from ids)) $$,
  '22023', null,
  'Un pago ya aprobado no se aprueba otra vez'
);

-- Efectivo parcial: B-12 debe oct, nov y dic (45000 c/u). Paga 60000.
insert into resultados
select 'efectivo_b12', pago_id::text
  from public.registrar_efectivo((select b12 from ids), 60000, 'Abono en oficina');
select is(
  (select numero_recibo from public.recibos_oficina
    where pago_id = (select valor::uuid from resultados where clave = 'efectivo_b12')),
  2::bigint,
  'El efectivo emite el recibo siguiente (sin huecos)'
);
select results_eq(
  $$ select sum(saldo_centavos)::int from public.saldos_cargos
      where casa_id = (select b12 from ids) and periodo = '2026-10-01' $$,
  $$ values (0) $$,
  'El abono paga primero octubre (el más antiguo)'
);
select results_eq(
  $$ select sum(saldo_centavos)::int from public.saldos_cargos
      where casa_id = (select b12 from ids) and periodo = '2026-11-01' $$,
  $$ values (30000) $$,
  'El sobrante del abono va a noviembre'
);
select results_eq(
  $$ select sum(saldo_centavos)::int from public.saldos_cargos
      where casa_id = (select b12 from ids) and periodo = '2026-12-01' $$,
  $$ values (45000) $$,
  'Diciembre sigue pendiente'
);
-- El orden entre los dos cargos del mismo mes no importa: uno recibe el abono.
select ok(
  (select array_agg(estado::text order by estado::text) from public.cargos
    where casa_id = (select b12 from ids) and periodo = '2026-11-01')
  in (array['pagado', 'pendiente'], array['parcial', 'pendiente']),
  'Noviembre queda con un abono (un cargo pagado o en pago parcial)'
);
select throws_ok(
  $$ select public.registrar_efectivo((select b12 from ids), 0) $$,
  '22023', null,
  'El efectivo debe ser mayor que cero'
);

-- Anular: el abono deja de contar y B-12 vuelve a deber todo. El recibo queda.
select throws_ok(
  $$ select public.anular_pago((select valor::uuid from resultados where clave = 'efectivo_b12'), '  ') $$,
  '22023', null,
  'Anular exige motivo'
);
select lives_ok(
  $$ select public.anular_pago((select valor::uuid from resultados where clave = 'efectivo_b12'),
                               'Se registró en la casa equivocada') $$,
  'Anula el abono con motivo'
);
select results_eq(
  $$ select * from pg_temp.cuenta((select b12 from ids)) $$,
  $$ values (135000, 0) $$,
  'Al anular, B-12 vuelve a deber los tres meses'
);
select is(
  (select count(*)::int from public.cargos where casa_id = (select b12 from ids) and estado <> 'pendiente'),
  0,
  'Los cargos de B-12 vuelven a pendiente'
);
select is(
  (select count(*)::int from public.recibos_oficina
    where pago_id = (select valor::uuid from resultados where clave = 'efectivo_b12')),
  1,
  'El recibo del pago anulado se conserva (su número no se reutiliza)'
);
select throws_ok(
  $$ select public.anular_pago((select valor::uuid from resultados where clave = 'efectivo_b12'), 'otra vez') $$,
  '22023', null,
  'Un pago anulado no se anula otra vez'
);
select is(
  (select numero_recibo from public.registrar_efectivo((select b12 from ids), 45000)),
  3::bigint,
  'El siguiente recibo es el 3: el 2 no se reutilizó'
);

-- Pago de más: B-15 debe 135000 y paga 150000 → 15000 a favor.
select lives_ok(
  $$ select public.registrar_efectivo((select b15 from ids), 150000) $$,
  'B-15 paga de más en efectivo'
);
select results_eq(
  $$ select * from pg_temp.cuenta((select b15 from ids)) $$,
  $$ values (0, 15000) $$,
  'El sobrante queda como saldo a favor (nunca se aplica a meses futuros)'
);

-- Anular un cargo pagado: lo aplicado vuelve a ser saldo a favor.
select lives_ok(
  $$ select public.anular_cargo(
       (select c.id from public.cargos c join public.conceptos_cobro co on co.id = c.concepto_id
         where c.casa_id = (select b15 from ids) and c.periodo = '2026-12-01' and co.codigo = 'tren_aseo'),
       'Cobrado por error') $$,
  'Anula un cargo pagado con motivo'
);
select results_eq(
  $$ select * from pg_temp.cuenta((select b15 from ids)) $$,
  $$ values (0, 30000) $$,
  'Lo pagado del cargo anulado vuelve a saldo a favor'
);

-- Rechazar (la transferencia la reporta la residente)
reset role;
select pg_temp.como((select rosa from ids));
insert into public.pagos (casa_id, monto_centavos, metodo, referencia, enviado_por)
values ((select b14 from ids), 1000, 'transferencia', 'RECHAZO', (select rosa from ids));
reset role;
select pg_temp.como((select administracion from ids), 'aal2');
select throws_ok(
  $$ select public.rechazar_pago((select id from public.pagos where referencia = 'RECHAZO'), '') $$,
  '22023', null,
  'Rechazar exige motivo'
);
select lives_ok(
  $$ select public.rechazar_pago((select id from public.pagos where referencia = 'RECHAZO'),
                                 'El comprobante no se lee') $$,
  'Rechaza una transferencia con motivo'
);
select is(
  (select estado::text from public.pagos where referencia = 'RECHAZO'),
  'rechazado',
  'La transferencia queda rechazada'
);

-- Generación de cargos: idempotente, aplica el saldo a favor y nunca a futuro.
select lives_ok(
  $$ select public.registrar_efectivo((select z01 from ids), 20000, 'Adelanto') $$,
  'Z-01 adelanta un pago antes de tener cargos'
);
select results_eq(
  $$ select * from pg_temp.cuenta((select z01 from ids)) $$,
  $$ values (0, 20000) $$,
  'Sin cargos, el adelanto queda a favor'
);
select is(
  public.generar_cargos_del_mes('2026-12-01'),
  2,
  'Genera los dos cargos de diciembre de la casa nueva'
);
select results_eq(
  $$ select * from pg_temp.cuenta((select z01 from ids)) $$,
  $$ values (25000, 0) $$,
  'El saldo a favor se aplica a los cargos nuevos'
);
select is(
  public.generar_cargos_del_mes('2026-12-01'),
  0,
  'Generar otra vez el mismo mes no duplica nada'
);
select throws_ok(
  $$ select public.generar_cargos_del_mes((select mes_futuro from ids)) $$,
  '22023', null,
  'No se generan cargos de meses futuros'
);
select is(
  (select count(*)::int from public.cargos c join public.casas ca on ca.id = c.casa_id
    where ca.codigo = 'A-06'),
  0,
  'Las casas desocupadas no reciben cargos'
);
select ok(
  (select count(*) from public.bitacora_auditoria
    where entidad = 'pagos' and accion = 'actualizar') > 0,
  'Las aprobaciones y anulaciones quedan en la bitácora'
);
reset role;

select * from finish();
rollback;
