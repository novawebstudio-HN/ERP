-- =============================================================================
-- H1 · 07 — Bitácora de auditoría y triggers comunes
-- =============================================================================
-- Cada INSERT o UPDATE en las tablas de negocio queda en bitacora_auditoria con
-- quién lo hizo, cómo estaba antes y cómo quedó. La bitácora es SOLO INSERCIÓN:
-- nadie (ni el administrador, ni la clave service_role) puede cambiarla o borrarla.

create table public.bitacora_auditoria (
  id bigint generated always as identity primary key,
  actor_id uuid,
  accion text not null check (accion in ('insertar', 'actualizar')),
  entidad text not null,
  entidad_id text,
  antes jsonb,
  despues jsonb,
  creado_en timestamptz not null default now()
);
comment on table public.bitacora_auditoria is
  'Registro inalterable de cambios. Lo llenan triggers; no admite UPDATE ni DELETE.';
create index bitacora_por_entidad on public.bitacora_auditoria (entidad, entidad_id);
create index bitacora_por_fecha on public.bitacora_auditoria (creado_en);

-- La bitácora no se modifica ni se borra, para ningún rol.
create function privado.impedir_cambios_bitacora()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'La bitácora de auditoría es de solo inserción: no se puede modificar ni borrar.'
    using errcode = 'P0001';
end;
$$;

create trigger bitacora_sin_cambios
  before update or delete on public.bitacora_auditoria
  for each row execute function privado.impedir_cambios_bitacora();

create trigger bitacora_sin_vaciar
  before truncate on public.bitacora_auditoria
  for each statement execute function privado.impedir_cambios_bitacora();

-- Registra el cambio. SECURITY DEFINER: escribe en la bitácora aunque el
-- usuario no tenga permiso directo sobre ella.
create function privado.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes jsonb;
  v_despues jsonb;
begin
  if tg_op = 'UPDATE' then
    v_antes := to_jsonb(old);
  end if;
  v_despues := to_jsonb(new);

  insert into public.bitacora_auditoria (actor_id, accion, entidad, entidad_id, antes, despues)
  values (
    auth.uid(),
    case tg_op when 'INSERT' then 'insertar' else 'actualizar' end,
    tg_table_name,
    coalesce(v_despues ->> 'id', v_despues ->> 'clave', v_despues ->> 'regla_id'),
    v_antes,
    v_despues
  );
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Conecta los triggers comunes a todas las tablas de negocio:
--   · registrar_auditoria   (después de INSERT o UPDATE)
--   · impedir_borrado       (antes de DELETE: nada se borra)
--   · marcar_actualizacion  (antes de UPDATE, si la tabla tiene actualizado_en)
-- -----------------------------------------------------------------------------
do $$
declare
  v_tabla text;
begin
  foreach v_tabla in array array[
    'casas', 'perfiles', 'roles_usuario', 'residencias',
    'conceptos_cobro', 'cargos', 'extractos_bancarios', 'movimientos_bancarios',
    'pagos', 'asignaciones_pago', 'recibos_oficina',
    'reglas_descuento', 'reglas_descuento_casas', 'firmas_descuento', 'descuentos_aplicados',
    'vehiculos', 'dispositivos_garita', 'pases_acceso', 'eventos_acceso',
    'configuracion'
  ]
  loop
    execute format(
      'create trigger auditar after insert or update on public.%I
         for each row execute function privado.registrar_auditoria()', v_tabla);
    execute format(
      'create trigger impedir_borrado before delete on public.%I
         for each row execute function privado.impedir_borrado()', v_tabla);

    if exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = v_tabla and column_name = 'actualizado_en'
    ) then
      execute format(
        'create trigger marcar_actualizacion before update on public.%I
           for each row execute function privado.marcar_actualizacion()', v_tabla);
    end if;
  end loop;
end;
$$;
