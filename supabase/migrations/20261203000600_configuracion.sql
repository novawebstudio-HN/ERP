-- =============================================================================
-- H1 · 06 — Configuración de negocio
-- =============================================================================
-- Valores que la colonia puede cambiar sin tocar código. Los montos de cada
-- concepto viven en conceptos_cobro; aquí van las reglas generales.

create table public.configuracion (
  clave text primary key check (clave ~ '^[a-z_]+$'),
  valor jsonb not null,
  descripcion text not null,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.perfiles (id)
);
comment on table public.configuracion is 'Ajustes de negocio (clave/valor). Ver docs/decisiones-abiertas.md.';

insert into public.configuracion (clave, valor, descripcion) values
  (
    'bloquear_pase_residente_con_mora',
    'false',
    'Si es true, la mora bloquea el pase QR del residente. Decisión abierta: por ahora NO bloquea.'
  ),
  (
    'dia_vencimiento',
    '10',
    'Día del mes en que vencen los cargos mensuales (valor provisional).'
  );

-- Conceptos de cobro con montos provisionales (confirmados como provisionales
-- por Eduardo el 2026-12-03). Se cambian desde la administración.
insert into public.conceptos_cobro (codigo, nombre, monto_predeterminado_centavos) values
  ('tren_aseo', 'Tren de aseo', 15000),
  ('cuota_patronato', 'Cuota del patronato', 30000);
