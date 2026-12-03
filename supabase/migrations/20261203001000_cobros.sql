-- =============================================================================
-- H3 — Cobros: cargos mensuales, aprobación de pagos, efectivo con recibo,
-- asignación a los cargos más antiguos y anulaciones.
-- =============================================================================
-- Reglas (CLAUDE.md §6 y Sistema-Pagos, invariantes de docs/PLAN.md §3):
--   · Todo movimiento de dinero pasa por estas funciones, nunca por UPDATE o
--     INSERT directo: así la asignación, el recibo y la bitácora siempre van
--     juntos y en la misma transacción.
--   · Un pago aprobado se aplica a los cargos MÁS ANTIGUOS con saldo. Nunca a
--     meses futuros: los cargos de un mes solo existen cuando ese mes empieza.
--     Lo que sobra queda como saldo a favor y se aplica solo al generar el
--     cargo del mes siguiente.
--   · Recibido no es verificado: aprobar un comprobante no prueba que el dinero
--     llegó al banco (eso lo hace la conciliación del H6).
--   · Nada se borra: anular deja el registro con su motivo, y las asignaciones
--     de un pago anulado dejan de contar porque solo cuentan las de pagos
--     aprobados.
--   · Los recibos de efectivo se numeran sin huecos y nunca se reutilizan.

create extension if not exists pg_cron with schema pg_catalog;

-- -----------------------------------------------------------------------------
-- 1. Las escrituras de dinero van solo por funciones
-- -----------------------------------------------------------------------------
drop policy "Administración registra pagos" on public.pagos;
drop policy "Administración edita pagos" on public.pagos;
drop policy "Administración asigna pagos" on public.asignaciones_pago;
drop policy "Administración emite recibos" on public.recibos_oficina;
drop policy "Administración crea cargos" on public.cargos;
drop policy "Administración edita cargos" on public.cargos;

revoke insert, update on public.asignaciones_pago, public.recibos_oficina, public.cargos
  from authenticated;
revoke update on public.pagos from authenticated;

-- El residente reporta su transferencia; si adjunta comprobante, debe estar
-- en la carpeta de SU casa dentro del bucket privado.
drop policy "Residente reporta transferencia" on public.pagos;
create policy "Residente reporta transferencia" on public.pagos for insert to authenticated
  with check (
    casa_id in (select privado.casas_del_usuario())
    and metodo = 'transferencia'
    and estado = 'en_revision'
    and enviado_por = (select auth.uid())
    and revisado_por is null
    and revisado_en is null
    and motivo_rechazo is null
    and motivo_anulacion is null
    and movimiento_bancario_id is null
    and verificado_banco_en is null
    and (ruta_comprobante is null or ruta_comprobante like casa_id::text || '/%')
  );

-- Cómo pagar: se muestra al residente. Las cuentas del patronato aún no se
-- conocen (decisión abierta); la administración lo cambia desde la app.
insert into public.configuracion (clave, valor, descripcion) values (
  'instrucciones_pago',
  to_jsonb('Pide a la administración los datos de la cuenta bancaria del patronato. Al transferir, escribe la referencia que te sugiere la app.'::text),
  'Texto que ve el residente con los datos para transferir (valor provisional).'
)
on conflict (clave) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Comprobantes: bucket PRIVADO (se ven con URLs firmadas de corta duración)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'comprobantes', 'comprobantes', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
)
on conflict (id) do nothing;

-- Ruta: <casa_id>/<archivo>. El residente sube solo a la carpeta de su casa.
create policy "Residente sube comprobantes de su casa" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'comprobantes'
    and (storage.foldername(name))[1] in (select c::text from privado.casas_del_usuario() c)
  );

create policy "Ver comprobantes" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'comprobantes'
    and (
      (select privado.es_personal())
      or (storage.foldername(name))[1] in (select c::text from privado.casas_del_usuario() c)
    )
  );

-- -----------------------------------------------------------------------------
-- 3. Saldo a favor: las asignaciones a un cargo anulado dejan de contar
-- -----------------------------------------------------------------------------
create or replace view public.estado_cuenta_casas
with (security_invoker = true)
as
select
  ca.id as casa_id,
  ca.codigo,
  coalesce(sum(s.saldo_centavos), 0)::integer as pendiente_centavos,
  coalesce(sum(s.saldo_centavos) filter (where s.vencido), 0)::integer as vencido_centavos,
  coalesce(max(f.a_favor), 0)::integer as saldo_a_favor_centavos,
  coalesce(sum(s.saldo_centavos) filter (where s.vencido), 0) > 0 as en_mora
from public.casas ca
left join public.saldos_cargos s on s.casa_id = ca.id
left join lateral (
  select
    coalesce(sum(p.monto_centavos), 0)
    - coalesce((
        select sum(ap.monto_centavos)
          from public.asignaciones_pago ap
          join public.pagos p2 on p2.id = ap.pago_id
          join public.cargos c2 on c2.id = ap.cargo_id
         where p2.casa_id = ca.id and p2.estado = 'aprobado' and c2.estado <> 'anulado'
      ), 0) as a_favor
    from public.pagos p
   where p.casa_id = ca.id and p.estado = 'aprobado'
) f on true
-- El guardia ve casas pero no montos: aquí no le sale ninguna fila.
where (select privado.es_personal()) or (select privado.es_proceso_interno())
   or ca.id in (select privado.casas_del_usuario())
group by ca.id, ca.codigo;

-- -----------------------------------------------------------------------------
-- 4. Funciones internas
-- -----------------------------------------------------------------------------
create function privado.exigir_administracion()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not privado.es_administrador() then
    raise exception 'Solo la administración, con verificación en dos pasos, puede hacer esto.'
      using errcode = '42501';
  end if;
end;
$$;

create function privado.exigir_motivo(p_motivo text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  if nullif(trim(coalesce(p_motivo, '')), '') is null then
    raise exception 'Escribe el motivo.' using errcode = '22023';
  end if;
  return trim(p_motivo);
end;
$$;

-- Cuánto de un pago ya está aplicado (sin contar cargos anulados).
create function privado.aplicado_del_pago(p_pago uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(a.monto_centavos), 0)::integer
    from public.asignaciones_pago a
    join public.cargos c on c.id = a.cargo_id
   where a.pago_id = p_pago and c.estado <> 'anulado';
$$;

-- Recalcula pendiente / parcial / pagado de un cargo según lo aplicado.
create function privado.actualizar_estado_cargo(p_cargo uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_saldo record;
  v_estado public.estado_cargo;
begin
  select * into v_saldo from public.saldos_cargos where cargo_id = p_cargo;
  if not found or v_saldo.estado = 'anulado' then
    return;
  end if;
  v_estado := case
    when v_saldo.saldo_centavos = 0 then 'pagado'
    when v_saldo.aplicado_centavos + v_saldo.descontado_centavos > 0 then 'parcial'
    else 'pendiente'
  end;
  update public.cargos set estado = v_estado where id = p_cargo and estado is distinct from v_estado;
end;
$$;

-- Aplica lo disponible de un pago aprobado a los cargos más antiguos con saldo.
create function privado.aplicar_pago(p_pago uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pago public.pagos;
  v_disponible integer;
  v_cargo record;
  v_monto integer;
begin
  select * into v_pago from public.pagos where id = p_pago for update;
  if not found or v_pago.estado <> 'aprobado' then
    return;
  end if;

  v_disponible := v_pago.monto_centavos - privado.aplicado_del_pago(p_pago);

  for v_cargo in
    select s.cargo_id, s.saldo_centavos
      from public.saldos_cargos s
     where s.casa_id = v_pago.casa_id
       and s.estado <> 'anulado'
       and s.saldo_centavos > 0
     order by s.periodo, s.fecha_vencimiento, s.cargo_id
  loop
    exit when v_disponible <= 0;
    v_monto := least(v_disponible, v_cargo.saldo_centavos);
    insert into public.asignaciones_pago (pago_id, cargo_id, monto_centavos)
    values (p_pago, v_cargo.cargo_id, v_monto)
    on conflict (pago_id, cargo_id)
      do update set monto_centavos = public.asignaciones_pago.monto_centavos + excluded.monto_centavos;
    v_disponible := v_disponible - v_monto;
    perform privado.actualizar_estado_cargo(v_cargo.cargo_id);
  end loop;
end;
$$;

-- Aplica el saldo a favor de una casa (pagos aprobados con sobrante, del más
-- viejo al más nuevo) a sus cargos con saldo.
create function privado.aplicar_saldo_a_favor(p_casa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pago uuid;
begin
  for v_pago in
    select p.id
      from public.pagos p
     where p.casa_id = p_casa
       and p.estado = 'aprobado'
       and p.monto_centavos > privado.aplicado_del_pago(p.id)
     order by coalesce(p.revisado_en, p.enviado_en), p.id
  loop
    perform privado.aplicar_pago(v_pago);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Funciones que usa la app (todas exigen administración con MFA)
-- -----------------------------------------------------------------------------

-- Genera los cargos del mes para cada casa ocupada y concepto activo.
-- Idempotente: si ya existen, no hace nada. La llama pg_cron el día 1 y la
-- administración puede llamarla a mano. Devuelve cuántos cargos creó.
create function public.generar_cargos_del_mes(p_periodo date default null)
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

  -- El saldo a favor (pagos adelantados) se aplica a los cargos nuevos.
  for v_casa in select id from public.casas where estado = 'ocupada'
  loop
    perform privado.aplicar_saldo_a_favor(v_casa);
  end loop;

  return v_creados;
end;
$$;
comment on function public.generar_cargos_del_mes(date) is
  'Crea los cargos del mes (casas ocupadas × conceptos activos). Idempotente.';

-- Aprueba una transferencia en revisión y la aplica a los cargos más antiguos.
create function public.aprobar_pago(p_pago uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform privado.exigir_administracion();
  update public.pagos
     set estado = 'aprobado', revisado_por = auth.uid(), revisado_en = now()
   where id = p_pago and estado = 'en_revision';
  if not found then
    raise exception 'Ese pago ya no está en revisión.' using errcode = '22023';
  end if;
  perform privado.aplicar_pago(p_pago);
end;
$$;

-- Rechaza una transferencia en revisión, con motivo.
create function public.rechazar_pago(p_pago uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_motivo text := privado.exigir_motivo(p_motivo);
begin
  perform privado.exigir_administracion();
  update public.pagos
     set estado = 'rechazado', motivo_rechazo = v_motivo,
         revisado_por = auth.uid(), revisado_en = now()
   where id = p_pago and estado = 'en_revision';
  if not found then
    raise exception 'Ese pago ya no está en revisión.' using errcode = '22023';
  end if;
end;
$$;

-- Efectivo en oficina: se aprueba al instante y emite un recibo numerado.
create function public.registrar_efectivo(p_casa uuid, p_monto_centavos integer, p_nota text default null)
returns table (pago_id uuid, numero_recibo bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pago uuid;
  v_numero bigint;
begin
  perform privado.exigir_administracion();
  if p_monto_centavos is null or p_monto_centavos <= 0 then
    raise exception 'El monto debe ser mayor que cero.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.casas where id = p_casa) then
    raise exception 'Esa casa no existe.' using errcode = '22023';
  end if;

  insert into public.pagos (
    casa_id, monto_centavos, metodo, referencia, estado,
    enviado_por, revisado_por, revisado_en
  ) values (
    p_casa, p_monto_centavos, 'efectivo_oficina',
    coalesce(nullif(trim(p_nota), ''), 'Efectivo en oficina'), 'aprobado',
    auth.uid(), auth.uid(), now()
  ) returning id into v_pago;

  v_numero := privado.siguiente_numero('recibos_oficina');
  insert into public.recibos_oficina (pago_id, numero_recibo, emitido_por)
  values (v_pago, v_numero, auth.uid());

  perform privado.aplicar_pago(v_pago);
  return query select v_pago, v_numero;
end;
$$;

-- Anula un pago aprobado, con motivo. Sus asignaciones dejan de contar (solo
-- cuentan las de pagos aprobados), los cargos vuelven a deber y el saldo a
-- favor de otros pagos de la casa se vuelve a aplicar. El recibo, si lo hay,
-- se conserva: su número no se reutiliza.
create function public.anular_pago(p_pago uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_motivo text := privado.exigir_motivo(p_motivo);
  v_casa uuid;
  v_cargo uuid;
begin
  perform privado.exigir_administracion();
  update public.pagos
     set estado = 'anulado', motivo_anulacion = v_motivo
   where id = p_pago and estado = 'aprobado'
  returning casa_id into v_casa;
  if not found then
    raise exception 'Solo se puede anular un pago aprobado.' using errcode = '22023';
  end if;

  for v_cargo in select cargo_id from public.asignaciones_pago where pago_id = p_pago
  loop
    perform privado.actualizar_estado_cargo(v_cargo);
  end loop;
  perform privado.aplicar_saldo_a_favor(v_casa);
end;
$$;

-- Anula un cargo cobrado por error, con motivo. Lo que se le había aplicado
-- vuelve a ser saldo a favor y se aplica a otros cargos de la casa.
create function public.anular_cargo(p_cargo uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_motivo text := privado.exigir_motivo(p_motivo);
  v_casa uuid;
begin
  perform privado.exigir_administracion();
  update public.cargos
     set estado = 'anulado', motivo_anulacion = v_motivo
   where id = p_cargo and estado <> 'anulado'
  returning casa_id into v_casa;
  if not found then
    raise exception 'Ese cargo ya estaba anulado.' using errcode = '22023';
  end if;
  perform privado.aplicar_saldo_a_favor(v_casa);
end;
$$;

revoke all on function
  public.generar_cargos_del_mes(date),
  public.aprobar_pago(uuid),
  public.rechazar_pago(uuid, text),
  public.registrar_efectivo(uuid, integer, text),
  public.anular_pago(uuid, text),
  public.anular_cargo(uuid, text)
  from public, anon;
grant execute on function
  public.generar_cargos_del_mes(date),
  public.aprobar_pago(uuid),
  public.rechazar_pago(uuid, text),
  public.registrar_efectivo(uuid, integer, text),
  public.anular_pago(uuid, text),
  public.anular_cargo(uuid, text)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Tarea mensual: día 1 a las 00:15 de Honduras (06:15 UTC)
-- -----------------------------------------------------------------------------
select cron.schedule(
  'generar-cargos-mensuales',
  '15 6 1 * *',
  $$ select public.generar_cargos_del_mes() $$
);
