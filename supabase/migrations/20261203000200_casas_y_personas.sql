-- =============================================================================
-- H1 · 02 — Casas, perfiles, roles y residencias
-- =============================================================================
-- Todo se organiza por casa, no por persona: las personas entran y salen
-- (residencias con fecha de inicio y fin) y el historial de la casa se conserva.

create table public.casas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[A-Za-z0-9-]+$'),
  bloque text,
  nota_direccion text,
  estado public.estado_casa not null default 'ocupada',
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
comment on table public.casas is 'Casas de la colonia. Código tipo "B-14".';

create table public.perfiles (
  id uuid primary key references auth.users (id) on delete restrict,
  nombre_completo text not null default '',
  telefono text,
  correo text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
comment on table public.perfiles is 'Datos de cada persona usuaria (id = auth.users.id).';

create table public.roles_usuario (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfiles (id),
  rol public.rol_usuario not null,
  cargo_junta public.cargo_junta,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (perfil_id, rol),
  -- Solo la Junta tiene cargo, y todo miembro de la Junta tiene uno.
  constraint cargo_solo_para_junta check ((rol = 'junta') = (cargo_junta is not null))
);
comment on table public.roles_usuario is 'Roles de cada persona. Una persona puede tener varios.';

-- Solo una persona activa por cargo de la Junta (presidente, secretario, tesorero).
create unique index un_cargo_activo_por_puesto
  on public.roles_usuario (cargo_junta)
  where rol = 'junta' and activo;

create table public.residencias (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas (id),
  perfil_id uuid not null references public.perfiles (id),
  tipo public.tipo_residencia not null,
  fecha_inicio date not null default privado.hoy_honduras(),
  fecha_fin date,
  es_contacto_principal boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint fechas_en_orden check (fecha_fin is null or fecha_fin >= fecha_inicio)
);
comment on table public.residencias is
  'Vínculo persona-casa con vigencia. Al salir un inquilino se pone fecha_fin; no se borra.';

create index residencias_por_perfil on public.residencias (perfil_id);
create index residencias_por_casa on public.residencias (casa_id);

-- -----------------------------------------------------------------------------
-- Perfil automático al crear un usuario en Auth (invitaciones del H2).
-- -----------------------------------------------------------------------------
create function privado.crear_perfil_de_usuario_nuevo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfiles (id, nombre_completo, correo, telefono)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nombre_completo', ''),
    new.email,
    new.phone
  );
  return new;
end;
$$;

create trigger crear_perfil_al_registrar
  after insert on auth.users
  for each row execute function privado.crear_perfil_de_usuario_nuevo();
