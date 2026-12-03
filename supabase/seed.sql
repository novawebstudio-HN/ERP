-- =============================================================================
-- Datos de prueba para el entorno LOCAL (supabase db reset).
-- =============================================================================
-- TODO ES FICTICIO. Nunca se carga en producción.
-- Contraseña de todos los usuarios de prueba: LasColinas.Local.2026
-- (solo existe en la base local de cada desarrollador).
--
-- Usuarios:
--   administracion@lascolinas.test  Administradora
--   presidencia@lascolinas.test     Junta: presidente (también residente de A-01)
--   secretaria@lascolinas.test      Junta: secretaria
--   tesoreria@lascolinas.test       Junta: tesorero
--   rosa@lascolinas.test            Residente propietaria de B-14 (contacto principal)
--   ivan@lascolinas.test            Inquilino actual de B-12 (contacto principal)
--   elena@lascolinas.test           Ex inquilina de B-12 (ya no vive ahí)
--   garita1@lascolinas.test         Guardia
--   garita2@lascolinas.test         Guardia

-- -----------------------------------------------------------------------------
-- Usuarios (Auth). El trigger crea su perfil automáticamente.
-- -----------------------------------------------------------------------------
do $$
declare
  v_usuario record;
begin
  for v_usuario in
    select * from (values
      ('00000000-0000-4000-a000-000000000001'::uuid, 'administracion@lascolinas.test', 'Ana Administradora (prueba)'),
      ('00000000-0000-4000-a000-000000000002'::uuid, 'presidencia@lascolinas.test', 'Pedro Presidente (prueba)'),
      ('00000000-0000-4000-a000-000000000003'::uuid, 'secretaria@lascolinas.test', 'Sara Secretaria (prueba)'),
      ('00000000-0000-4000-a000-000000000004'::uuid, 'tesoreria@lascolinas.test', 'Tomás Tesorero (prueba)'),
      ('00000000-0000-4000-a000-000000000005'::uuid, 'rosa@lascolinas.test', 'Rosa Residente (prueba)'),
      ('00000000-0000-4000-a000-000000000006'::uuid, 'ivan@lascolinas.test', 'Iván Inquilino (prueba)'),
      ('00000000-0000-4000-a000-000000000007'::uuid, 'elena@lascolinas.test', 'Elena Exinquilina (prueba)'),
      ('00000000-0000-4000-a000-000000000008'::uuid, 'garita1@lascolinas.test', 'Gabriel Guardia (prueba)'),
      ('00000000-0000-4000-a000-000000000009'::uuid, 'garita2@lascolinas.test', 'Gloria Guardia (prueba)')
    ) as t (id, correo, nombre)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_usuario.id, 'authenticated', 'authenticated',
      v_usuario.correo, extensions.crypt('LasColinas.Local.2026', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}',
      jsonb_build_object('nombre_completo', v_usuario.nombre),
      now(), now(), '', '', '', ''
    );
    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), v_usuario.id, v_usuario.id::text,
      jsonb_build_object('sub', v_usuario.id::text, 'email', v_usuario.correo, 'email_verified', true),
      'email', now(), now(), now()
    );
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Roles
-- -----------------------------------------------------------------------------
insert into public.roles_usuario (perfil_id, rol, cargo_junta) values
  ('00000000-0000-4000-a000-000000000001', 'administrador', null),
  ('00000000-0000-4000-a000-000000000002', 'junta', 'presidente'),
  ('00000000-0000-4000-a000-000000000002', 'residente', null),
  ('00000000-0000-4000-a000-000000000003', 'junta', 'secretario'),
  ('00000000-0000-4000-a000-000000000004', 'junta', 'tesorero'),
  ('00000000-0000-4000-a000-000000000005', 'residente', null),
  ('00000000-0000-4000-a000-000000000006', 'residente', null),
  ('00000000-0000-4000-a000-000000000007', 'residente', null),
  ('00000000-0000-4000-a000-000000000008', 'guardia', null),
  ('00000000-0000-4000-a000-000000000009', 'guardia', null);

-- -----------------------------------------------------------------------------
-- Casas (12, en los bloques A y B). A-06 está desocupada.
-- -----------------------------------------------------------------------------
insert into public.casas (codigo, bloque, estado)
select codigo, left(codigo, 1), case when codigo = 'A-06' then 'desocupada' else 'ocupada' end::public.estado_casa
  from unnest(array[
    'A-01', 'A-02', 'A-03', 'A-04', 'A-05', 'A-06',
    'B-10', 'B-11', 'B-12', 'B-13', 'B-14', 'B-15'
  ]) as codigo;

-- -----------------------------------------------------------------------------
-- Residencias
-- -----------------------------------------------------------------------------
insert into public.residencias (casa_id, perfil_id, tipo, fecha_inicio, fecha_fin, es_contacto_principal)
select c.id, r.perfil_id, r.tipo::public.tipo_residencia, r.inicio, r.fin, r.principal
  from (values
    ('A-01', '00000000-0000-4000-a000-000000000002'::uuid, 'propietario', date '2020-03-01', null::date, true),
    ('B-14', '00000000-0000-4000-a000-000000000005'::uuid, 'propietario', date '2018-06-15', null::date, true),
    ('B-12', '00000000-0000-4000-a000-000000000007'::uuid, 'inquilino', date '2025-01-01', date '2026-08-31', false),
    ('B-12', '00000000-0000-4000-a000-000000000006'::uuid, 'inquilino', date '2026-09-01', null::date, true)
  ) as r (codigo, perfil_id, tipo, inicio, fin, principal)
  join public.casas c on c.codigo = r.codigo;

-- -----------------------------------------------------------------------------
-- Vehículos
-- -----------------------------------------------------------------------------
insert into public.vehiculos (casa_id, placa, descripcion)
select c.id, v.placa, v.descripcion
  from (values
    ('A-01', 'HCC9012', 'Pickup blanco'),
    ('B-14', 'HAB1234', 'Sedán gris'),
    ('B-12', 'PDA5678', 'Camioneta azul')
  ) as v (codigo, placa, descripcion)
  join public.casas c on c.codigo = v.codigo;

-- -----------------------------------------------------------------------------
-- Cargos de octubre, noviembre y diciembre de 2026 para las casas ocupadas.
-- -----------------------------------------------------------------------------
insert into public.cargos (casa_id, concepto_id, periodo, monto_centavos, fecha_vencimiento)
select ca.id, co.id, p.periodo, co.monto_predeterminado_centavos, p.periodo + 9
  from public.casas ca
  cross join public.conceptos_cobro co
  cross join (values (date '2026-10-01'), (date '2026-11-01'), (date '2026-12-01')) as p (periodo)
 where ca.estado = 'ocupada';

-- -----------------------------------------------------------------------------
-- Pagos de ejemplo
--   · B-14: pagó octubre y noviembre por transferencia (aprobados); la de
--     diciembre está en revisión.
--   · A-01: pagó los tres meses en efectivo en oficina, con recibo.
--   · B-12: no ha pagado nada (en mora).
-- -----------------------------------------------------------------------------
do $$
declare
  v_b14 uuid := (select id from public.casas where codigo = 'B-14');
  v_a01 uuid := (select id from public.casas where codigo = 'A-01');
  v_admin uuid := '00000000-0000-4000-a000-000000000001';
  v_rosa uuid := '00000000-0000-4000-a000-000000000005';
  v_pago uuid;
  v_mes date;
begin
  foreach v_mes in array array[date '2026-10-01', date '2026-11-01']
  loop
    insert into public.pagos (
      casa_id, monto_centavos, metodo, referencia, estado, enviado_por, enviado_en,
      revisado_por, revisado_en
    ) values (
      v_b14, 45000, 'transferencia', 'B14-' || to_char(v_mes, 'YYYY-MM'), 'aprobado', v_rosa,
      v_mes + 5, v_admin, v_mes + 6
    ) returning id into v_pago;

    insert into public.asignaciones_pago (pago_id, cargo_id, monto_centavos)
    select v_pago, c.id, c.monto_centavos
      from public.cargos c where c.casa_id = v_b14 and c.periodo = v_mes;
    update public.cargos set estado = 'pagado' where casa_id = v_b14 and periodo = v_mes;
  end loop;

  insert into public.pagos (casa_id, monto_centavos, metodo, referencia, estado, enviado_por)
  values (v_b14, 45000, 'transferencia', 'B14-2026-12', 'en_revision', v_rosa);

  insert into public.pagos (
    casa_id, monto_centavos, metodo, referencia, estado, enviado_por, revisado_por, revisado_en
  ) values (
    v_a01, 135000, 'efectivo_oficina', 'Efectivo oficina', 'aprobado', v_admin, v_admin, now()
  ) returning id into v_pago;

  insert into public.asignaciones_pago (pago_id, cargo_id, monto_centavos)
  select v_pago, c.id, c.monto_centavos from public.cargos c where c.casa_id = v_a01;
  update public.cargos set estado = 'pagado' where casa_id = v_a01;

  insert into public.recibos_oficina (pago_id, numero_recibo, emitido_por)
  values (v_pago, privado.siguiente_numero('recibos_oficina'), v_admin);
end;
$$;

-- -----------------------------------------------------------------------------
-- Garita
-- -----------------------------------------------------------------------------
insert into public.dispositivos_garita (nombre, registrado_por)
values ('Garita principal — tableta 1', '00000000-0000-4000-a000-000000000001');

insert into public.pases_acceso (
  casa_id, tipo, nombre_visita, placa, valido_desde, valido_hasta, uso_unico, emitido_por
)
select id, 'visita', 'Carlos Visitante (prueba)', 'HDX4321',
       now(), now() + interval '1 day', true, '00000000-0000-4000-a000-000000000005'
  from public.casas where codigo = 'B-14';
