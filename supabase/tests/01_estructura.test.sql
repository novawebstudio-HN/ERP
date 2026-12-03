-- =============================================================================
-- Pruebas de estructura: reglas que valen para TODAS las tablas.
-- Si alguien agrega una tabla sin RLS, sin auditoría o con permiso de borrar,
-- estas pruebas fallan.
-- Se ejecutan con: npm run supabase:pruebas
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- RLS ------------------------------------------------------------------------
select is(
  (select array_agg(tablename::text order by tablename) from pg_tables
    where schemaname = 'public' and not rowsecurity),
  null,
  'Todas las tablas de public tienen RLS activo'
);

-- Permisos -------------------------------------------------------------------
select is(
  (select array_agg(distinct table_name::text) from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'),
  null,
  'El rol anónimo no tiene permisos sobre ninguna tabla'
);

select is(
  (select array_agg(distinct grantee || ':' || table_name || ':' || privilege_type)
     from information_schema.role_table_grants
    where table_schema = 'public'
      and grantee in ('authenticated', 'service_role')
      and privilege_type in ('DELETE', 'TRUNCATE')),
  null,
  'Nadie (ni service_role) tiene permiso de DELETE o TRUNCATE'
);

select is(
  (select array_agg(privilege_type::text order by privilege_type)
     from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'bitacora_auditoria'
      and grantee in ('authenticated', 'service_role')
      and privilege_type in ('INSERT', 'UPDATE')),
  null,
  'Nadie puede escribir directamente en la bitácora'
);

-- Triggers comunes -----------------------------------------------------------
select is(
  (select array_agg(t.tablename::text order by t.tablename)
     from pg_tables t
    where t.schemaname = 'public'
      and t.tablename <> 'bitacora_auditoria'
      and not exists (
        select 1 from information_schema.triggers g
         where g.event_object_schema = 'public'
           and g.event_object_table = t.tablename
           and g.trigger_name = 'auditar'
      )),
  null,
  'Todas las tablas de negocio tienen trigger de auditoría'
);

select is(
  (select array_agg(t.tablename::text order by t.tablename)
     from pg_tables t
    where t.schemaname = 'public'
      and t.tablename <> 'bitacora_auditoria'
      and not exists (
        select 1 from information_schema.triggers g
         where g.event_object_schema = 'public'
           and g.event_object_table = t.tablename
           and g.trigger_name = 'impedir_borrado'
      )),
  null,
  'Todas las tablas de negocio tienen el trigger que impide borrar'
);

-- Nada se borra, ni siquiera con el usuario dueño de la base -----------------
select throws_ok(
  $$ delete from public.casas where codigo = 'A-06' $$,
  'P0001', null,
  'Ni el dueño de la base puede borrar una casa'
);

select throws_ok(
  $$ delete from public.pagos $$,
  'P0001', null,
  'Ni el dueño de la base puede borrar pagos'
);

-- La bitácora es inalterable -------------------------------------------------
select throws_ok(
  $$ update public.bitacora_auditoria set entidad = 'alterada' $$,
  'P0001', null,
  'La bitácora no se puede modificar'
);

select throws_ok(
  $$ delete from public.bitacora_auditoria $$,
  'P0001', null,
  'La bitácora no se puede borrar'
);

select throws_ok(
  $$ truncate public.bitacora_auditoria $$,
  'P0001', null,
  'La bitácora no se puede vaciar'
);

-- La auditoría registra el antes y el después --------------------------------
update public.casas set nota_direccion = 'Frente al parque' where codigo = 'A-02';

select results_eq(
  $$ select accion, antes ->> 'nota_direccion', despues ->> 'nota_direccion'
       from public.bitacora_auditoria
      where entidad = 'casas'
        and entidad_id = (select id::text from public.casas where codigo = 'A-02')
      order by id desc limit 1 $$,
  $$ values ('actualizar'::text, null::text, 'Frente al parque'::text) $$,
  'Un cambio queda en la bitácora con el valor anterior y el nuevo'
);

-- Numeración de recibos sin huecos -------------------------------------------
select is(
  privado.siguiente_numero('recibos_oficina') + 1,
  privado.siguiente_numero('recibos_oficina'),
  'El contador de recibos avanza de uno en uno'
);

-- Reglas de datos ------------------------------------------------------------
select throws_ok(
  $$ update public.pagos set estado = 'rechazado' where estado = 'en_revision' $$,
  '23514', null,
  'Un pago no se puede rechazar sin motivo'
);

select throws_ok(
  $$ insert into public.cargos (casa_id, concepto_id, periodo, monto_centavos, fecha_vencimiento)
     select c.casa_id, c.concepto_id, c.periodo, 100, c.fecha_vencimiento
       from public.cargos c limit 1 $$,
  '23505', null,
  'No puede haber dos cargos del mismo concepto, casa y mes'
);

select * from finish();
rollback;
