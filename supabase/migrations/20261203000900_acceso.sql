-- =============================================================================
-- H2 — Acceso y roles.
--
-- La Edge Function invitar-usuario necesita saber si quien la llama es la
-- administración CON MFA. Esa regla ya existe en privado.es_administrador(),
-- pero el esquema privado no se expone por la API; esta función pública solo la
-- consulta (no da ningún permiso nuevo).
-- =============================================================================

create function public.puede_administrar()
returns boolean
language sql
stable
set search_path = ''
as $$
  select privado.es_administrador();
$$;

comment on function public.puede_administrar() is
  'true si la sesión actual es de la administración y pasó por MFA (aal2).';

revoke all on function public.puede_administrar() from public, anon;
grant execute on function public.puede_administrar() to authenticated;
