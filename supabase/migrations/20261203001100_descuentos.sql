-- =============================================================================
-- H4 — Descuentos con multifirma de la Junta
-- =============================================================================
-- Reglas (CLAUDE.md §6), todas cumplidas aquí y no solo en la interfaz:
--   · La administración crea la regla en BORRADOR (la puede editar) y la envía
--     a FIRMAS PENDIENTES. Desde ese momento ya no se edita.
--   · Se ACTIVA solo con las 3 aprobaciones: presidente, secretario y tesorero,
--     cada uno con su propio usuario y MFA (una firma por cargo).
--   · Un solo rechazo (con comentario) la pasa a RECHAZADA.
--   · Una regla activa no se edita: si hay que cambiarla, se crea otra.
--   · Al pasar su fecha final, la regla queda VENCIDA (tarea diaria).
--
-- Cómo se aplica un descuento:
--   · A los cargos (no anulados) cuyo mes cae dentro de la vigencia de la regla
--     y de su alcance (todas las casas, un concepto o casas elegidas).
--   · Porcentaje: sobre el monto del cargo. Monto fijo: por cada cargo.
--   · Nunca más que lo que el cargo aún debe: un descuento no devuelve dinero
--     ya pagado (ver docs/decisiones-abiertas.md).
--   · Al activarse se aplica a los cargos ya generados de su vigencia, y cada
--     mes, al generar los cargos, se aplica ANTES del saldo a favor.

-- -----------------------------------------------------------------------------
-- 1. Permisos: la administración solo toca borradores
-- -----------------------------------------------------------------------------
drop policy "Administración crea reglas" on public.reglas_descuento;
drop policy "Administración edita reglas" on public.reglas_descuento;
drop policy "Administración asigna casas a reglas" on public.reglas_descuento_casas;
drop policy "Administración aplica descuentos" on public.descuentos_aplicados;

revoke insert, update on public.descuentos_aplicados from authenticated;

create policy "Administración crea reglas en borrador" on public.reglas_descuento
  for insert to authenticated
  with check (
    (select privado.es_administrador())
    and creado_por = (select auth.uid())
    and estado = 'borrador'
  );

-- Solo borradores, y el cambio de estado no se hace con UPDATE sino con
-- enviar_regla_a_firmas() y las firmas.
create policy "Administración edita borradores" on public.reglas_descuento
  for update to authenticated
  using ((select privado.es_administrador()) and estado = 'borrador')
  with check ((select privado.es_administrador()) and estado = 'borrador');

create policy "Administración elige casas de un borrador" on public.reglas_descuento_casas
  for insert to authenticated
  with check (
    (select privado.es_administrador())
    and exists (
      select 1 from public.reglas_descuento r where r.id = regla_id and r.estado = 'borrador'
    )
  );

-- -----------------------------------------------------------------------------
-- 2. Aplicar una regla a los cargos
-- -----------------------------------------------------------------------------
create function privado.aplicar_regla(p_regla uuid, p_periodo date default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_regla public.reglas_descuento;
  v_cargo record;
  v_monto integer;
  v_aplicados integer := 0;
begin
  select * into v_regla from public.reglas_descuento where id = p_regla;
  if not found or v_regla.estado <> 'activa' then
    return 0;
  end if;

  for v_cargo in
    select s.cargo_id, s.monto_centavos, s.saldo_centavos
      from public.saldos_cargos s
     where s.estado <> 'anulado'
       and s.saldo_centavos > 0
       and s.periodo >= date_trunc('month', v_regla.valido_desde)::date
       and (v_regla.valido_hasta is null or s.periodo <= v_regla.valido_hasta)
       and (p_periodo is null or s.periodo = p_periodo)
       and (
         v_regla.alcance = 'todas'
         or (v_regla.alcance = 'concepto' and s.concepto_id = v_regla.concepto_id)
         or (
           v_regla.alcance = 'casas'
           and s.casa_id in (select rc.casa_id from public.reglas_descuento_casas rc where rc.regla_id = p_regla)
         )
       )
       and not exists (
         select 1 from public.descuentos_aplicados d
          where d.regla_id = p_regla and d.cargo_id = s.cargo_id
       )
     order by s.periodo, s.cargo_id
  loop
    v_monto := least(
      v_cargo.saldo_centavos,
      case v_regla.tipo
        when 'porcentaje' then round(v_cargo.monto_centavos * v_regla.porcentaje / 100)::integer
        else v_regla.monto_centavos
      end
    );
    continue when v_monto <= 0;
    insert into public.descuentos_aplicados (regla_id, cargo_id, monto_centavos)
    values (p_regla, v_cargo.cargo_id, v_monto);
    perform privado.actualizar_estado_cargo(v_cargo.cargo_id);
    v_aplicados := v_aplicados + 1;
  end loop;
  return v_aplicados;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Firmas: solo mientras la regla espera firmas; activan o rechazan solas
-- -----------------------------------------------------------------------------
create function privado.revisar_firma()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.reglas_descuento where id = new.regla_id and estado = 'firmas_pendientes'
  ) then
    raise exception 'Esta regla ya no está esperando firmas.' using errcode = '22023';
  end if;
  new.firmado_en := now();
  return new;
end;
$$;

create trigger revisar_firma
  before insert on public.firmas_descuento
  for each row execute function privado.revisar_firma();

create function privado.resolver_regla()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aprobaciones integer;
begin
  if new.decision = 'rechazar' then
    update public.reglas_descuento set estado = 'rechazada' where id = new.regla_id;
    return null;
  end if;

  select count(distinct cargo_junta) into v_aprobaciones
    from public.firmas_descuento
   where regla_id = new.regla_id and decision = 'aprobar';

  if v_aprobaciones = 3 then
    update public.reglas_descuento set estado = 'activa' where id = new.regla_id;
    perform privado.aplicar_regla(new.regla_id);
  end if;
  return null;
end;
$$;

create trigger resolver_regla
  after insert on public.firmas_descuento
  for each row execute function privado.resolver_regla();

-- -----------------------------------------------------------------------------
-- 4. Funciones que usa la app
-- -----------------------------------------------------------------------------

-- La administración envía un borrador a la Junta. Ya no se podrá editar.
create function public.enviar_regla_a_firmas(p_regla uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_regla public.reglas_descuento;
begin
  perform privado.exigir_administracion();
  select * into v_regla from public.reglas_descuento where id = p_regla for update;
  if not found or v_regla.estado <> 'borrador' then
    raise exception 'Solo se envía a firmas una regla en borrador.' using errcode = '22023';
  end if;
  if v_regla.alcance = 'casas'
     and not exists (select 1 from public.reglas_descuento_casas where regla_id = p_regla) then
    raise exception 'Elige al menos una casa para esta regla.' using errcode = '22023';
  end if;
  update public.reglas_descuento set estado = 'firmas_pendientes' where id = p_regla;
end;
$$;

-- Marca como vencidas las reglas activas cuya vigencia terminó (tarea diaria).
create function public.vencer_reglas_descuento()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_vencidas integer;
begin
  if not (privado.es_administrador() or privado.es_proceso_interno()) then
    raise exception 'Solo la administración puede hacer esto.' using errcode = '42501';
  end if;
  with vencidas as (
    update public.reglas_descuento
       set estado = 'vencida'
     where estado = 'activa' and valido_hasta < privado.hoy_honduras()
    returning id
  )
  select count(*) into v_vencidas from vencidas;
  return v_vencidas;
end;
$$;

-- generar_cargos_del_mes: igual que en el H3, pero aplica los descuentos
-- activos ANTES del saldo a favor.
create or replace function public.generar_cargos_del_mes(p_periodo date default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mes_actual date := date_trunc('month', privado.hoy_honduras())::date;
  v_periodo date := date_trunc('month', coalesce(p_periodo, privado.hoy_honduras()))::date;
  v_dia integer;
  v_creados integer;
  v_regla uuid;
  v_casa uuid;
begin
  if not (privado.es_administrador() or privado.es_proceso_interno()) then
    raise exception 'Solo la administración puede generar cargos.' using errcode = '42501';
  end if;
  if v_periodo > v_mes_actual then
    raise exception 'No se generan cargos de meses futuros.' using errcode = '22023';
  end if;

  select least(greatest(coalesce((valor #>> '{}')::integer, 10), 1), 28)
    into v_dia
    from public.configuracion
   where clave = 'dia_vencimiento';
  v_dia := coalesce(v_dia, 10);

  with nuevos as (
    insert into public.cargos (casa_id, concepto_id, periodo, monto_centavos, fecha_vencimiento)
    select ca.id, co.id, v_periodo, co.monto_predeterminado_centavos, v_periodo + (v_dia - 1)
      from public.casas ca
      cross join public.conceptos_cobro co
     where ca.estado = 'ocupada' and co.activo
    on conflict (casa_id, concepto_id, periodo) do nothing
    returning casa_id
  )
  select count(*) into v_creados from nuevos;

  for v_regla in select id from public.reglas_descuento where estado = 'activa'
  loop
    perform privado.aplicar_regla(v_regla, v_periodo);
  end loop;

  for v_casa in select id from public.casas where estado = 'ocupada'
  loop
    perform privado.aplicar_saldo_a_favor(v_casa);
  end loop;

  return v_creados;
end;
$$;

revoke all on function public.enviar_regla_a_firmas(uuid), public.vencer_reglas_descuento()
  from public, anon;
grant execute on function public.enviar_regla_a_firmas(uuid), public.vencer_reglas_descuento()
  to authenticated;

-- Todos los días a las 00:05 de Honduras (06:05 UTC).
select cron.schedule(
  'vencer-reglas-descuento',
  '5 6 * * *',
  $$ select public.vencer_reglas_descuento() $$
);
