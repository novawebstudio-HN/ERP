-- =============================================================================
-- H1 · 01 — Tipos (enums) y utilidades comunes
-- =============================================================================
-- Todos los valores van en español. Montos en centavos de lempira (enteros).
-- Zona horaria de negocio: America/Tegucigalpa.

-- Esquema privado: funciones de apoyo que NO se exponen por la API de Supabase.
create schema if not exists privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.estado_casa as enum ('ocupada', 'desocupada');
create type public.rol_usuario as enum ('residente', 'guardia', 'administrador', 'junta');
create type public.cargo_junta as enum ('presidente', 'secretario', 'tesorero');
create type public.tipo_residencia as enum ('propietario', 'inquilino');

create type public.estado_cargo as enum ('pendiente', 'parcial', 'pagado', 'anulado');
create type public.metodo_pago as enum ('transferencia', 'efectivo_oficina', 'tarjeta');
create type public.estado_pago as enum ('en_revision', 'aprobado', 'rechazado', 'anulado');

create type public.tipo_descuento as enum ('porcentaje', 'monto_fijo');
create type public.alcance_descuento as enum ('todas', 'concepto', 'casas');
create type public.estado_regla_descuento as enum (
  'borrador', 'firmas_pendientes', 'activa', 'rechazada', 'vencida'
);
create type public.decision_firma as enum ('aprobar', 'rechazar');

create type public.tipo_pase as enum ('residente', 'visita');
create type public.direccion_acceso as enum ('entrada', 'salida');

-- -----------------------------------------------------------------------------
-- Utilidades
-- -----------------------------------------------------------------------------

-- Fecha de hoy en Honduras (no en UTC).
create function privado.hoy_honduras()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Tegucigalpa')::date;
$$;

-- Mantiene actualizado_en al día en cada UPDATE.
create function privado.marcar_actualizacion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

-- "Nada se borra": bloquea DELETE en las tablas de negocio, para cualquier rol.
-- Las correcciones se hacen con anulaciones (estado + motivo).
create function privado.impedir_borrado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'No se permite borrar registros de %. Use una anulación con motivo.',
    tg_table_name
    using errcode = 'P0001';
end;
$$;
