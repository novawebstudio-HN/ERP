-- =============================================================================
-- H6 — Conciliación con el extracto del BAC, cierre de mes y reportes
-- =============================================================================
-- Reglas (CLAUDE.md §6 y Sistema-Pagos, docs/EXTRACTO_BANCARIO.md):
--   · Recibido no es verificado. Una transferencia aprobada queda verificada
--     cuando un movimiento del extracto del BAC la respalda. Un movimiento
--     verifica un solo pago (pagos.movimiento_bancario_id es único).
--   · Coincidencia exacta = mismo monto y mismo número de referencia del banco,
--     y es la única posible en las dos direcciones. Esas se confirman solas al
--     importar. Las demás (mismo monto, fechas cercanas) quedan como sugerencia
--     y las confirma una persona.
--   · El extracto se revisa también aquí, no solo en el navegador: la cadena de
--     saldos tiene que cuadrar al centavo y el archivo no se importa dos veces.
--   · Nada se borra: deshacer una verificación deja el registro en
--     `conciliaciones` con su motivo.
--   · Un mes cerrado no se modifica: no se anulan sus cargos ni sus pagos, no
--     se le generan cargos y los descuentos nuevos ya no lo tocan. Lo que sí
--     se permite es pagar deuda vieja (el cargo pasa a pagado).

-- -----------------------------------------------------------------------------
-- 1. Extractos y movimientos: solo entran por importar_extracto()
-- -----------------------------------------------------------------------------
alter table public.extractos_bancarios
  add column cuenta_ultimos4 text check (cuenta_ultimos4 ~ '^[0-9]{4}$'),
  add column saldo_inicial_centavos bigint,
  add column saldo_final_centavos bigint,
  add column movimientos_en_archivo integer not null default 0 check (movimientos_en_archivo >= 0),
  add column movimientos_nuevos integer not null default 0 check (movimientos_nuevos >= 0);

-- monto_centavos: positivo = crédito (entró dinero), negativo = débito.
alter table public.movimientos_bancarios
  add column codigo text,
  add column balance_centavos bigint,
  add column orden integer check (orden > 0);
comment on column public.movimientos_bancarios.monto_centavos is
  'Positivo si entró dinero (crédito), negativo si salió (débito).';

create index movimientos_por_fecha on public.movimientos_bancarios (fecha);

drop policy "Administración importa extractos" on public.extractos_bancarios;
drop policy "Administración importa movimientos" on public.movimientos_bancarios;
revoke insert, update on public.extractos_bancarios, public.movimientos_bancarios from authenticated;

-- Número de referencia o autorización que da el banco (6 a 9 dígitos en el
-- BAC). Lo escribe el residente al reportar; con él se concilia solo.
alter table public.pagos
  add column referencia_banco text check (referencia_banco ~ '^[0-9]{4,20}$');
comment on column public.pagos.referencia_banco is
  'Número de referencia del banco (solo dígitos). Sirve para conciliar contra el extracto.';

insert into public.configuracion (clave, valor, descripcion) values (
  'cuenta_cobro_ultimos_cuatro',
  'null'::jsonb,
  'Últimos 4 dígitos de la cuenta del patronato en el BAC. Si se llena, solo se aceptan extractos de esa cuenta (valor provisional: sin definir).'
)
on conflict (clave) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Registro de conciliaciones (automáticas, manuales y deshechas)
-- -----------------------------------------------------------------------------
create table public.conciliaciones (
  id uuid primary key default gen_random_uuid(),
  pago_id uuid not null references public.pagos (id),
  movimiento_id uuid not null references public.movimientos_bancarios (id),
  tipo text not null check (tipo in ('automatica', 'manual')),
  hecha_por uuid references public.perfiles (id),
  hecha_en timestamptz not null default now(),
  deshecha_por uuid references public.perfiles (id),
  deshecha_en timestamptz,
  motivo_deshacer text,
  actualizado_en timestamptz not null default now(),
  constraint deshacer_con_motivo check (
    (deshecha_en is null) = (nullif(trim(motivo_deshacer), '') is null)
  )
);
comment on table public.conciliaciones is
  'Qué movimiento del banco respalda cada pago, quién lo decidió y si se deshizo (con motivo).';
create unique index una_conciliacion_vigente_por_pago
  on public.conciliaciones (pago_id) where deshecha_en is null;
create unique index una_conciliacion_vigente_por_movimiento
  on public.conciliaciones (movimiento_id) where deshecha_en is null;

alter table public.conciliaciones enable row level security;
revoke all on public.conciliaciones from anon;
revoke insert, update, delete, truncate, references, trigger on public.conciliaciones
  from authenticated, service_role;
grant select on public.conciliaciones to authenticated;
create policy "Ver conciliaciones" on public.conciliaciones for select to authenticated
  using ((select privado.es_personal()));

create trigger auditar after insert or update on public.conciliaciones
  for each row execute function privado.registrar_auditoria();
create trigger impedir_borrado before delete on public.conciliaciones
  for each row execute function privado.impedir_borrado();
create trigger marcar_actualizacion before update on public.conciliaciones
  for each row execute function privado.marcar_actualizacion();

-- -----------------------------------------------------------------------------
-- 3. Cierres de mes
-- -----------------------------------------------------------------------------
create table public.cierres_mes (
  id uuid primary key default gen_random_uuid(),
  periodo date not null unique check (extract(day from periodo) = 1),
  resumen jsonb not null,
  cerrado_por uuid not null references public.perfiles (id),
  cerrado_en timestamptz not null default now()
);
comment on table public.cierres_mes is
  'Meses cerrados con su cuadre. Un mes cerrado no se modifica: las correcciones van al mes siguiente.';

alter table public.cierres_mes enable row level security;
revoke all on public.cierres_mes from anon;
revoke insert, update, delete, truncate, references, trigger on public.cierres_mes
  from authenticated, service_role;
grant select on public.cierres_mes to authenticated;
create policy "Ver cierres" on public.cierres_mes for select to authenticated
  using ((select privado.es_personal()));

create trigger auditar after insert or update on public.cierres_mes
  for each row execute function privado.registrar_auditoria();
create trigger impedir_borrado before delete on public.cierres_mes
  for each row execute function privado.impedir_borrado();

-- Un cierre no se edita.
create function privado.impedir_cambios_cierre()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Un mes cerrado no se modifica.' using errcode = '22023';
end;
$$;
create trigger cierre_sin_cambios before update on public.cierres_mes
  for each row execute function privado.impedir_cambios_cierre();

create function privado.mes_cerrado(p_fecha date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.cierres_mes where periodo = date_trunc('month', p_fecha)::date
  );
$$;

create function privado.nombre_del_mes(p_periodo date)
returns text
language sql
immutable
set search_path = ''
as $$
  select (array['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
                'septiembre', 'octubre', 'noviembre', 'diciembre'])[extract(month from p_periodo)::integer]
         || ' de ' || extract(year from p_periodo)::integer;
$$;

create function privado.error_mes_cerrado(p_periodo date)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'El mes de % ya está cerrado. Las correcciones se hacen como ajuste en el mes siguiente.',
    privado.nombre_del_mes(p_periodo)
    using errcode = '22023';
end;
$$;

-- Cargos de un mes cerrado: no se crean, no cambian de monto y no se anulan.
-- Sí pueden pasar a pagado o parcial (alguien pagó deuda vieja).
create function privado.proteger_cargos_mes_cerrado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if privado.mes_cerrado(new.periodo) then
      perform privado.error_mes_cerrado(new.periodo);
    end if;
  elsif privado.mes_cerrado(old.periodo)
     and (
       new.monto_centavos is distinct from old.monto_centavos
       or new.periodo is distinct from old.periodo
       or new.casa_id is distinct from old.casa_id
       or new.concepto_id is distinct from old.concepto_id
       or new.fecha_vencimiento is distinct from old.fecha_vencimiento
       or (new.estado = 'anulado' and old.estado <> 'anulado')
     ) then
    perform privado.error_mes_cerrado(old.periodo);
  end if;
  return new;
end;
$$;
create trigger proteger_mes_cerrado before insert or update on public.cargos
  for each row execute function privado.proteger_cargos_mes_cerrado();

-- Pagos recibidos en un mes cerrado: no se anulan.
create function privado.proteger_pagos_mes_cerrado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fecha date := (old.enviado_en at time zone 'America/Tegucigalpa')::date;
begin
  if new.estado = 'anulado' and old.estado <> 'anulado' and privado.mes_cerrado(v_fecha) then
    perform privado.error_mes_cerrado(date_trunc('month', v_fecha)::date);
  end if;
  return new;
end;
$$;
create trigger proteger_mes_cerrado before update on public.pagos
  for each row execute function privado.proteger_pagos_mes_cerrado();

-- Los descuentos que se activan después no tocan meses cerrados.
create or replace function privado.aplicar_regla(p_regla uuid, p_periodo date default null)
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
       and not privado.mes_cerrado(s.periodo)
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
-- 4. Conciliación
-- -----------------------------------------------------------------------------
-- Solo los dígitos, sin ceros a la izquierda: "000412-001" → "412001".
create function privado.solo_digitos(p_texto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(ltrim(regexp_replace(coalesce(p_texto, ''), '[^0-9]', '', 'g'), '0'), '');
$$;

-- Ventana de fechas en que un depósito puede corresponder a un pago: hasta 60
-- días antes de que el residente lo reportara y hasta 3 días después.
create function privado.fecha_compatible(p_movimiento date, p_reportado timestamptz)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_movimiento between (p_reportado at time zone 'America/Tegucigalpa')::date - 60
                          and (p_reportado at time zone 'America/Tegucigalpa')::date + 3;
$$;

-- Verifica solas las coincidencias exactas. Devuelve cuántas verificó.
create function privado.conciliar_automatico(p_actor uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_par record;
  v_total integer := 0;
begin
  for v_par in
    with candidatos as (
      select p.id as pago_id, p.estado as estado_pago, m.id as movimiento_id
        from public.pagos p
        join public.movimientos_bancarios m
          on m.monto_centavos = p.monto_centavos
         and privado.solo_digitos(m.referencia) is not null
         and privado.solo_digitos(m.referencia) in (
               privado.solo_digitos(p.referencia_banco),
               case when p.referencia ~ '^\s*[0-9]+\s*$' then privado.solo_digitos(p.referencia) end
             )
         and privado.fecha_compatible(m.fecha, p.enviado_en)
       where p.metodo = 'transferencia'
         -- Un pago en revisión también reclama el depósito: si hay dos
         -- candidatos, ninguno es exacto.
         and p.estado in ('aprobado', 'en_revision')
         and p.movimiento_bancario_id is null
         and m.monto_centavos > 0
         and not exists (select 1 from public.pagos u where u.movimiento_bancario_id = m.id)
         -- Lo que una persona deshizo no se vuelve a unir solo.
         and not exists (
           select 1 from public.conciliaciones x
            where x.pago_id = p.id and x.movimiento_id = m.id and x.deshecha_en is not null
         )
    )
    select c.pago_id, c.movimiento_id
      from candidatos c
     where c.estado_pago = 'aprobado'
       and (select count(*) from candidatos c2 where c2.pago_id = c.pago_id) = 1
       and (select count(*) from candidatos c3 where c3.movimiento_id = c.movimiento_id) = 1
  loop
    update public.pagos
       set movimiento_bancario_id = v_par.movimiento_id, verificado_banco_en = now()
     where id = v_par.pago_id and movimiento_bancario_id is null and estado = 'aprobado';
    if found then
      insert into public.conciliaciones (pago_id, movimiento_id, tipo, hecha_por)
      values (v_par.pago_id, v_par.movimiento_id, 'automatica', p_actor);
      v_total := v_total + 1;
    end if;
  end loop;
  return v_total;
end;
$$;

-- Importa el extracto ya leído en el navegador (src/lib/banco/extracto-bac.ts)
-- y lo vuelve a revisar aquí. Devuelve el resumen de lo que pasó.
create function public.importar_extracto(
  p_nombre_archivo text,
  p_hash_archivo text,
  p_cuenta text,
  p_saldo_inicial_centavos bigint,
  p_movimientos jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ultimos4 text := right(regexp_replace(coalesce(p_cuenta, ''), '[^0-9]', '', 'g'), 4);
  v_esperada text;
  v_extracto uuid;
  v_fila record;
  v_saldo bigint := p_saldo_inicial_centavos;
  v_debito bigint;
  v_credito bigint;
  v_balance bigint;
  v_total integer := 0;
  v_nuevos integer := 0;
  v_depositos_nuevos integer := 0;
  v_fecha date;
  v_desde date;
  v_hasta date;
  v_hash text;
  v_id uuid;
begin
  perform privado.exigir_administracion();

  if p_hash_archivo is null or p_hash_archivo !~ '^[0-9a-f]{64}$' then
    raise exception 'El archivo no se pudo leer bien. Vuelve a elegirlo.' using errcode = '22023';
  end if;
  if nullif(trim(coalesce(p_nombre_archivo, '')), '') is null then
    raise exception 'Falta el nombre del archivo.' using errcode = '22023';
  end if;
  if p_saldo_inicial_centavos is null then
    raise exception 'El extracto no trae el saldo inicial.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_movimientos) is distinct from 'array' or jsonb_array_length(p_movimientos) = 0 then
    raise exception 'El extracto no trae movimientos.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_movimientos) > 5000 then
    raise exception 'El extracto tiene demasiados movimientos. Descarga un mes a la vez.' using errcode = '22023';
  end if;

  select valor #>> '{}' into v_esperada from public.configuracion where clave = 'cuenta_cobro_ultimos_cuatro';
  if v_esperada ~ '^[0-9]{4}$' and v_esperada is distinct from v_ultimos4 then
    raise exception 'Ese extracto no es de la cuenta de cobro del patronato. Revisa que sea la cuenta correcta.'
      using errcode = '22023';
  end if;

  if exists (select 1 from public.extractos_bancarios where hash_archivo = p_hash_archivo) then
    raise exception 'Ese archivo ya se había importado.' using errcode = '22023';
  end if;

  -- Revisar todo antes de guardar nada: la cadena de saldos tiene que cuadrar.
  for v_fila in select value as m from jsonb_array_elements(p_movimientos)
  loop
    begin
      v_fecha := (v_fila.m ->> 'fecha')::date;
      v_debito := (v_fila.m ->> 'debito_centavos')::bigint;
      v_credito := (v_fila.m ->> 'credito_centavos')::bigint;
      v_balance := (v_fila.m ->> 'balance_centavos')::bigint;
    exception when others then
      raise exception 'El extracto trae una fila que no se entiende.' using errcode = '22023';
    end;
    if v_fecha is null or v_debito is null or v_credito is null or v_balance is null
       or v_debito < 0 or v_credito < 0 or (v_debito > 0 and v_credito > 0) then
      raise exception 'El extracto trae una fila que no se entiende.' using errcode = '22023';
    end if;
    v_saldo := v_saldo - v_debito + v_credito;
    if v_saldo <> v_balance then
      raise exception 'Ese archivo no cuadra: los saldos no suman. Descárgalo de nuevo del banco sin modificarlo.'
        using errcode = '22023';
    end if;
    v_desde := least(v_desde, v_fecha);
    v_hasta := greatest(v_hasta, v_fecha);
  end loop;

  insert into public.extractos_bancarios (
    banco, nombre_archivo, hash_archivo, fecha_desde, fecha_hasta, importado_por,
    cuenta_ultimos4, saldo_inicial_centavos, saldo_final_centavos
  ) values (
    'BAC', trim(p_nombre_archivo), p_hash_archivo, v_desde, v_hasta, auth.uid(),
    nullif(v_ultimos4, ''), p_saldo_inicial_centavos, v_saldo
  )
  returning id into v_extracto;

  for v_fila in
    select value as m, ordinality as orden from jsonb_array_elements(p_movimientos) with ordinality
  loop
    v_total := v_total + 1;
    v_debito := (v_fila.m ->> 'debito_centavos')::bigint;
    v_credito := (v_fila.m ->> 'credito_centavos')::bigint;
    -- La fila entera, saldo incluido: dos descargas que se solapan dan la misma
    -- huella para el mismo movimiento, y la referencia sola se repite.
    v_hash := encode(sha256(convert_to(concat_ws('|',
      v_fila.m ->> 'fecha', trim(v_fila.m ->> 'referencia'), upper(trim(v_fila.m ->> 'codigo')),
      trim(v_fila.m ->> 'descripcion'), v_debito, v_credito, (v_fila.m ->> 'balance_centavos')::bigint
    ), 'UTF8')), 'hex');

    insert into public.movimientos_bancarios (
      extracto_id, fecha, monto_centavos, referencia, descripcion, hash, codigo, balance_centavos, orden
    ) values (
      v_extracto,
      (v_fila.m ->> 'fecha')::date,
      v_credito - v_debito,
      nullif(trim(v_fila.m ->> 'referencia'), ''),
      nullif(trim(v_fila.m ->> 'descripcion'), ''),
      v_hash,
      nullif(upper(trim(v_fila.m ->> 'codigo')), ''),
      (v_fila.m ->> 'balance_centavos')::bigint,
      v_fila.orden
    )
    on conflict (hash) do nothing
    returning id into v_id;

    if v_id is not null then
      v_nuevos := v_nuevos + 1;
      if v_credito > 0 then
        v_depositos_nuevos := v_depositos_nuevos + 1;
      end if;
    end if;
    v_id := null;
  end loop;

  update public.extractos_bancarios
     set movimientos_en_archivo = v_total, movimientos_nuevos = v_nuevos
   where id = v_extracto;

  return jsonb_build_object(
    'extracto_id', v_extracto,
    'movimientos', v_total,
    'nuevos', v_nuevos,
    'repetidos', v_total - v_nuevos,
    'depositos_nuevos', v_depositos_nuevos,
    'verificados', privado.conciliar_automatico(auth.uid())
  );
end;
$$;

-- Vuelve a buscar coincidencias exactas (por ejemplo, después de aprobar
-- transferencias que llegaron antes que el extracto).
create function public.conciliar_pendientes()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform privado.exigir_administracion();
  return privado.conciliar_automatico(auth.uid());
end;
$$;

-- Una persona confirma que un depósito respalda un pago aprobado.
create function public.verificar_con_movimiento(p_pago uuid, p_movimiento uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pago public.pagos;
  v_movimiento public.movimientos_bancarios;
begin
  perform privado.exigir_administracion();
  select * into v_pago from public.pagos where id = p_pago for update;
  if not found or v_pago.metodo <> 'transferencia' or v_pago.estado <> 'aprobado' then
    raise exception 'Solo se verifica una transferencia aprobada.' using errcode = '22023';
  end if;
  if v_pago.movimiento_bancario_id is not null then
    raise exception 'Ese pago ya estaba verificado con el banco.' using errcode = '22023';
  end if;
  select * into v_movimiento from public.movimientos_bancarios where id = p_movimiento for update;
  if not found or v_movimiento.monto_centavos <= 0 then
    raise exception 'Ese movimiento no es un depósito.' using errcode = '22023';
  end if;
  if v_movimiento.monto_centavos <> v_pago.monto_centavos then
    raise exception 'El monto del depósito no coincide con el del pago.' using errcode = '22023';
  end if;
  if exists (select 1 from public.pagos where movimiento_bancario_id = p_movimiento) then
    raise exception 'Ese depósito ya respalda otro pago.' using errcode = '22023';
  end if;

  update public.pagos
     set movimiento_bancario_id = p_movimiento, verificado_banco_en = now()
   where id = p_pago;
  insert into public.conciliaciones (pago_id, movimiento_id, tipo, hecha_por)
  values (p_pago, p_movimiento, 'manual', auth.uid());
end;
$$;

-- Deshace una verificación equivocada, con motivo. El registro se conserva.
create function public.deshacer_verificacion(p_pago uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_motivo text := privado.exigir_motivo(p_motivo);
  v_movimiento uuid;
begin
  perform privado.exigir_administracion();
  select movimiento_bancario_id into v_movimiento from public.pagos where id = p_pago for update;
  if v_movimiento is null then
    raise exception 'Ese pago no está verificado con el banco.' using errcode = '22023';
  end if;
  update public.pagos
     set movimiento_bancario_id = null, verificado_banco_en = null
   where id = p_pago;
  update public.conciliaciones
     set deshecha_en = now(), deshecha_por = auth.uid(), motivo_deshacer = v_motivo
   where pago_id = p_pago and movimiento_id = v_movimiento and deshecha_en is null;
  -- Verificaciones anteriores a este registro (no tienen fila): se anota igual.
  if not found then
    insert into public.conciliaciones (
      pago_id, movimiento_id, tipo, hecha_por, hecha_en, deshecha_en, deshecha_por, motivo_deshacer
    ) values (p_pago, v_movimiento, 'manual', null, now(), now(), auth.uid(), v_motivo);
  end if;
end;
$$;

-- Pares que una persona debería revisar: mismo monto y fechas cercanas, pero
-- sin el número de referencia del banco o con más de una opción.
create function public.sugerencias_conciliacion()
returns table (pago_id uuid, movimiento_id uuid, misma_referencia boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform privado.exigir_administracion();
  return query
  select p.id, m.id,
         coalesce(privado.solo_digitos(m.referencia) in (
           privado.solo_digitos(p.referencia_banco),
           case when p.referencia ~ '^\s*[0-9]+\s*$' then privado.solo_digitos(p.referencia) end
         ), false)
    from public.pagos p
    join public.movimientos_bancarios m
      on m.monto_centavos = p.monto_centavos
     and privado.fecha_compatible(m.fecha, p.enviado_en)
   where p.metodo = 'transferencia'
     and p.estado = 'aprobado'
     and p.movimiento_bancario_id is null
     and m.monto_centavos > 0
     and not exists (select 1 from public.pagos u where u.movimiento_bancario_id = m.id)
     and not exists (
       select 1 from public.conciliaciones x
        where x.pago_id = p.id and x.movimiento_id = m.id and x.deshecha_en is not null
     )
   order by p.enviado_en, m.fecha;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Cuadre y cierre del mes
-- -----------------------------------------------------------------------------
-- Cuadre de un mes. Lo pueden ver la administración y la Junta.
create function public.resumen_del_mes(p_periodo date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_periodo date := date_trunc('month', p_periodo)::date;
  v_inicio timestamptz := v_periodo::timestamp at time zone 'America/Tegucigalpa';
  v_fin timestamptz := (v_periodo + interval '1 month')::timestamp at time zone 'America/Tegucigalpa';
  v_cargos jsonb;
  v_pagos jsonb;
begin
  if not privado.es_personal() then
    raise exception 'Solo la administración y la Junta, con verificación en dos pasos, pueden ver esto.'
      using errcode = '42501';
  end if;

  select jsonb_build_object(
           'casas', count(distinct s.casa_id),
           'cargado_centavos', coalesce(sum(s.monto_centavos), 0),
           'descontado_centavos', coalesce(sum(s.descontado_centavos), 0),
           'cobrado_centavos', coalesce(sum(s.aplicado_centavos), 0),
           'pendiente_centavos', coalesce(sum(s.saldo_centavos), 0),
           'casas_al_dia', (
             select count(*) from (
               select s2.casa_id from public.saldos_cargos s2
                where s2.periodo = v_periodo and s2.estado <> 'anulado'
                group by s2.casa_id having sum(s2.saldo_centavos) = 0
             ) x
           )
         )
    into v_cargos
    from public.saldos_cargos s
   where s.periodo = v_periodo and s.estado <> 'anulado';

  select jsonb_build_object(
           'transferencias', count(*) filter (where p.metodo = 'transferencia'),
           'transferencias_centavos', coalesce(sum(p.monto_centavos) filter (where p.metodo = 'transferencia'), 0),
           'transferencias_verificadas', count(*) filter (
             where p.metodo = 'transferencia' and p.movimiento_bancario_id is not null),
           'transferencias_verificadas_centavos', coalesce(sum(p.monto_centavos) filter (
             where p.metodo = 'transferencia' and p.movimiento_bancario_id is not null), 0),
           'efectivo', count(*) filter (where p.metodo = 'efectivo_oficina'),
           'efectivo_centavos', coalesce(sum(p.monto_centavos) filter (where p.metodo = 'efectivo_oficina'), 0),
           'total_centavos', coalesce(sum(p.monto_centavos), 0)
         )
    into v_pagos
    from public.pagos p
   where p.estado = 'aprobado' and p.enviado_en >= v_inicio and p.enviado_en < v_fin;

  return jsonb_build_object(
    'periodo', v_periodo,
    'cargos', v_cargos,
    'pagos_recibidos', v_pagos,
    'pagos_anulados', (
      select count(*) from public.pagos p
       where p.estado = 'anulado' and p.enviado_en >= v_inicio and p.enviado_en < v_fin
    ),
    'recibos_emitidos', (
      select count(*) from public.recibos_oficina r
       where r.emitido_en >= v_inicio and r.emitido_en < v_fin
    ),
    'depositos_sin_pago', (
      select count(*) from public.movimientos_bancarios m
       where m.monto_centavos > 0 and m.fecha >= v_periodo and m.fecha < (v_periodo + interval '1 month')::date
         and not exists (select 1 from public.pagos u where u.movimiento_bancario_id = m.id)
    )
  );
end;
$$;

-- Cierra un mes que ya terminó. Guarda el cuadre y desde ahí el mes no se toca.
create function public.cerrar_mes(p_periodo date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_periodo date := date_trunc('month', p_periodo)::date;
  v_resumen jsonb;
begin
  perform privado.exigir_administracion();
  if p_periodo is null then
    raise exception 'Elige el mes que quieres cerrar.' using errcode = '22023';
  end if;
  if v_periodo >= date_trunc('month', privado.hoy_honduras())::date then
    raise exception 'Solo se cierra un mes que ya terminó.' using errcode = '22023';
  end if;
  -- Dos cierres a la vez del mismo mes: gana uno.
  perform pg_advisory_xact_lock(hashtext('cerrar_mes'), (extract(year from v_periodo) * 100 + extract(month from v_periodo))::integer);
  if privado.mes_cerrado(v_periodo) then
    raise exception 'El mes de % ya estaba cerrado.', privado.nombre_del_mes(v_periodo) using errcode = '22023';
  end if;

  v_resumen := public.resumen_del_mes(v_periodo);
  insert into public.cierres_mes (periodo, resumen, cerrado_por)
  values (v_periodo, v_resumen, auth.uid());
  return v_resumen;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Permisos de las funciones
-- -----------------------------------------------------------------------------
revoke all on function
  privado.mes_cerrado(date),
  privado.nombre_del_mes(date),
  privado.error_mes_cerrado(date),
  privado.solo_digitos(text),
  privado.fecha_compatible(date, timestamptz),
  privado.conciliar_automatico(uuid)
  from public;

revoke all on function
  public.importar_extracto(text, text, text, bigint, jsonb),
  public.conciliar_pendientes(),
  public.verificar_con_movimiento(uuid, uuid),
  public.deshacer_verificacion(uuid, text),
  public.sugerencias_conciliacion(),
  public.resumen_del_mes(date),
  public.cerrar_mes(date)
  from public, anon;
grant execute on function
  public.importar_extracto(text, text, text, bigint, jsonb),
  public.conciliar_pendientes(),
  public.verificar_con_movimiento(uuid, uuid),
  public.deshacer_verificacion(uuid, text),
  public.sugerencias_conciliacion(),
  public.resumen_del_mes(date),
  public.cerrar_mes(date)
  to authenticated;
