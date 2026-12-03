-- =============================================================================
-- H1 · 03 — Cobros, pagos, recibos y extractos del banco
-- =============================================================================
-- Montos en centavos de lempira (integer). Recibido no es verificado: un pago
-- aprobado solo queda verificado cuando un movimiento del extracto del BAC lo
-- respalda (movimiento_bancario_id, único: un movimiento verifica un solo pago).

create table public.conceptos_cobro (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[a-z_]+$'),
  nombre text not null,
  monto_predeterminado_centavos integer not null check (monto_predeterminado_centavos >= 0),
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
comment on table public.conceptos_cobro is 'Conceptos que se cobran cada mes (tren de aseo, cuota).';

create table public.cargos (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas (id),
  concepto_id uuid not null references public.conceptos_cobro (id),
  -- Primer día del mes al que corresponde el cargo.
  periodo date not null check (extract(day from periodo) = 1),
  monto_centavos integer not null check (monto_centavos >= 0),
  fecha_vencimiento date not null,
  estado public.estado_cargo not null default 'pendiente',
  motivo_anulacion text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (casa_id, concepto_id, periodo),
  constraint anulacion_con_motivo check (
    estado <> 'anulado' or nullif(trim(motivo_anulacion), '') is not null
  )
);
comment on table public.cargos is 'Lo que cada casa debe por concepto y mes. Único por casa, concepto y mes.';
create index cargos_por_casa on public.cargos (casa_id, periodo);

create table public.extractos_bancarios (
  id uuid primary key default gen_random_uuid(),
  banco text not null default 'BAC',
  nombre_archivo text not null,
  hash_archivo text not null unique,
  fecha_desde date,
  fecha_hasta date,
  importado_por uuid references public.perfiles (id),
  importado_en timestamptz not null default now()
);
comment on table public.extractos_bancarios is 'Extractos del banco importados (hash para no repetirlos).';

create table public.movimientos_bancarios (
  id uuid primary key default gen_random_uuid(),
  extracto_id uuid not null references public.extractos_bancarios (id),
  fecha date not null,
  monto_centavos bigint not null,
  referencia text,
  descripcion text,
  hash text not null unique,
  creado_en timestamptz not null default now()
);
comment on table public.movimientos_bancarios is 'Movimientos de un extracto. El hash evita duplicados.';

create table public.pagos (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas (id),
  monto_centavos integer not null check (monto_centavos > 0),
  metodo public.metodo_pago not null,
  referencia text,
  -- Ruta del comprobante en el bucket privado (Storage), no una URL pública.
  ruta_comprobante text,
  estado public.estado_pago not null default 'en_revision',
  enviado_por uuid references public.perfiles (id),
  enviado_en timestamptz not null default now(),
  revisado_por uuid references public.perfiles (id),
  revisado_en timestamptz,
  motivo_rechazo text,
  motivo_anulacion text,
  movimiento_bancario_id uuid unique references public.movimientos_bancarios (id),
  verificado_banco_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint rechazo_con_motivo check (
    estado <> 'rechazado' or nullif(trim(motivo_rechazo), '') is not null
  ),
  constraint anulacion_con_motivo check (
    estado <> 'anulado' or nullif(trim(motivo_anulacion), '') is not null
  ),
  constraint verificacion_completa check (
    (movimiento_bancario_id is null) = (verificado_banco_en is null)
  )
);
comment on table public.pagos is
  'Pagos por casa. Recibido (aprobado) no es lo mismo que verificado contra el banco.';
create index pagos_por_casa on public.pagos (casa_id, enviado_en);
create index pagos_por_estado on public.pagos (estado);

create table public.asignaciones_pago (
  id uuid primary key default gen_random_uuid(),
  pago_id uuid not null references public.pagos (id),
  cargo_id uuid not null references public.cargos (id),
  monto_centavos integer not null check (monto_centavos > 0),
  creado_en timestamptz not null default now(),
  unique (pago_id, cargo_id)
);
comment on table public.asignaciones_pago is
  'Cuánto de cada pago se aplicó a cada cargo (los más antiguos primero).';
create index asignaciones_por_cargo on public.asignaciones_pago (cargo_id);

create table public.recibos_oficina (
  id uuid primary key default gen_random_uuid(),
  pago_id uuid not null unique references public.pagos (id),
  numero_recibo bigint not null unique check (numero_recibo > 0),
  emitido_por uuid not null references public.perfiles (id),
  emitido_en timestamptz not null default now()
);
comment on table public.recibos_oficina is 'Recibos de efectivo en oficina. Numeración sin huecos.';

-- -----------------------------------------------------------------------------
-- Numeración sin huecos.
-- Una secuencia de Postgres deja huecos si una transacción falla; este contador
-- se bloquea con la fila y solo avanza si la transacción se confirma.
-- -----------------------------------------------------------------------------
create table privado.contadores (
  nombre text primary key,
  valor bigint not null default 0 check (valor >= 0)
);
insert into privado.contadores (nombre) values ('recibos_oficina');

create function privado.siguiente_numero(nombre_contador text)
returns bigint
language sql
security definer
set search_path = ''
as $$
  update privado.contadores
     set valor = valor + 1
   where nombre = nombre_contador
  returning valor;
$$;
revoke all on function privado.siguiente_numero(text) from public;
