-- =============================================================================
-- H1 · 04 — Descuentos con multifirma de la Junta
-- =============================================================================
-- El flujo completo (activación solo con 3 aprobaciones, un rechazo la rechaza)
-- se hace cumplir con funciones y triggers en el H4. Aquí va la estructura.

create table public.reglas_descuento (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  descripcion text,
  tipo public.tipo_descuento not null,
  porcentaje numeric(5, 2) check (porcentaje > 0 and porcentaje <= 100),
  monto_centavos integer check (monto_centavos > 0),
  alcance public.alcance_descuento not null,
  concepto_id uuid references public.conceptos_cobro (id),
  valido_desde date not null,
  valido_hasta date,
  estado public.estado_regla_descuento not null default 'borrador',
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint valor_segun_tipo check (
    (tipo = 'porcentaje' and porcentaje is not null and monto_centavos is null)
    or (tipo = 'monto_fijo' and monto_centavos is not null and porcentaje is null)
  ),
  constraint concepto_segun_alcance check ((alcance = 'concepto') = (concepto_id is not null)),
  constraint vigencia_en_orden check (valido_hasta is null or valido_hasta >= valido_desde)
);
comment on table public.reglas_descuento is
  'Reglas de descuento. Solo se activan con la firma de presidente, secretario y tesorero.';

-- Casas a las que aplica una regla con alcance "casas".
create table public.reglas_descuento_casas (
  regla_id uuid not null references public.reglas_descuento (id),
  casa_id uuid not null references public.casas (id),
  creado_en timestamptz not null default now(),
  primary key (regla_id, casa_id)
);

create table public.firmas_descuento (
  id uuid primary key default gen_random_uuid(),
  regla_id uuid not null references public.reglas_descuento (id),
  cargo_junta public.cargo_junta not null,
  perfil_id uuid not null references public.perfiles (id),
  decision public.decision_firma not null,
  comentario text,
  firmado_en timestamptz not null default now(),
  unique (regla_id, cargo_junta),
  constraint rechazo_con_comentario check (
    decision <> 'rechazar' or nullif(trim(comentario), '') is not null
  )
);
comment on table public.firmas_descuento is 'Una firma por cargo de la Junta y regla.';

create table public.descuentos_aplicados (
  id uuid primary key default gen_random_uuid(),
  regla_id uuid not null references public.reglas_descuento (id),
  cargo_id uuid not null references public.cargos (id),
  monto_centavos integer not null check (monto_centavos > 0),
  creado_en timestamptz not null default now(),
  unique (regla_id, cargo_id)
);
comment on table public.descuentos_aplicados is 'Descuento efectivamente aplicado a un cargo.';
create index descuentos_por_cargo on public.descuentos_aplicados (cargo_id);
