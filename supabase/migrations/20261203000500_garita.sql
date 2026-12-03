-- =============================================================================
-- H1 · 05 — Garita: vehículos, dispositivos, pases QR y eventos de acceso
-- =============================================================================
-- Ninguna de estas tablas tiene montos: el guardia trabaja solo con ellas.

create table public.vehiculos (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas (id),
  -- Se guarda en mayúsculas y sin espacios para buscar fácil (ej. "HAB1234").
  placa text not null check (placa ~ '^[A-Z0-9-]+$'),
  descripcion text,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
comment on table public.vehiculos is 'Vehículos de cada casa, para que la garita busque por placa.';
create unique index un_vehiculo_activo_por_placa on public.vehiculos (placa) where activo;
create index vehiculos_por_casa on public.vehiculos (casa_id);

create table public.dispositivos_garita (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  registrado_por uuid references public.perfiles (id),
  ultima_sincronizacion_en timestamptz,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
comment on table public.dispositivos_garita is 'Celulares o tabletas registrados para la garita.';

create table public.pases_acceso (
  -- El id es el "jti" del token firmado que viaja en el QR.
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas (id),
  tipo public.tipo_pase not null,
  nombre_visita text,
  placa text check (placa ~ '^[A-Z0-9-]+$'),
  valido_desde timestamptz not null,
  valido_hasta timestamptz not null,
  uso_unico boolean not null default false,
  emitido_por uuid references public.perfiles (id),
  emitido_en timestamptz not null default now(),
  revocado_en timestamptz,
  motivo_revocacion text,
  constraint vigencia_en_orden check (valido_hasta > valido_desde),
  constraint visita_con_nombre check (
    tipo <> 'visita' or nullif(trim(nombre_visita), '') is not null
  ),
  constraint revocacion_con_motivo check (
    revocado_en is null or nullif(trim(motivo_revocacion), '') is not null
  )
);
comment on table public.pases_acceso is 'Pases QR de residentes y visitas. Se revocan, no se borran.';
create index pases_por_casa on public.pases_acceso (casa_id, valido_hasta);

create table public.eventos_acceso (
  id uuid primary key default gen_random_uuid(),
  pase_id uuid references public.pases_acceso (id),
  casa_id uuid not null references public.casas (id),
  direccion public.direccion_acceso not null,
  guardia_id uuid not null references public.perfiles (id),
  dispositivo_id uuid references public.dispositivos_garita (id),
  -- Hora real del evento (puede ser anterior a la sincronización si fue sin conexión).
  ocurrido_en timestamptz not null,
  sincronizado_en timestamptz not null default now(),
  sin_conexion boolean not null default false,
  requiere_revision boolean not null default false,
  nota text,
  creado_en timestamptz not null default now()
);
comment on table public.eventos_acceso is 'Entradas y salidas registradas en la garita.';
create index eventos_por_casa on public.eventos_acceso (casa_id, ocurrido_en);
create index eventos_por_pase on public.eventos_acceso (pase_id);
