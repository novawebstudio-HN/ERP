-- =============================================================================
-- H1 · 08 — Seguridad: permisos, RLS en todas las tablas y vistas de saldo
-- =============================================================================
-- La seguridad vive en la base de datos. La app usa la clave pública de
-- Supabase; lo que cada usuario puede ver o cambiar lo deciden estas reglas.
--
-- Resumen:
--   · Residente: solo las casas donde tiene una residencia vigente.
--   · Guardia: casas, vehículos, pases y eventos. Ninguna tabla con montos.
--   · Administrador y Junta: solo con sesión MFA (aal2). Sin MFA no ven nada
--     administrativo, aunque tengan el rol.
--   · Nadie borra (además hay un trigger que lo impide). Nadie toca la bitácora.

-- -----------------------------------------------------------------------------
-- 1. Privilegios base
-- -----------------------------------------------------------------------------
-- Sin acceso anónimo a ninguna tabla.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
-- Nadie borra ni vacía tablas (ni siquiera la clave service_role).
revoke delete, truncate, references, trigger on all tables in schema public
  from authenticated, service_role;

alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public
  revoke delete, truncate, references, trigger on tables from authenticated, service_role;

-- La bitácora solo se lee; la escriben los triggers.
revoke insert, update on public.bitacora_auditoria from authenticated, service_role;

-- Perfiles: cada quien edita solo su nombre y teléfono; el correo viene de Auth.
revoke insert, update on public.perfiles from authenticated;
grant update (nombre_completo, telefono) on public.perfiles to authenticated;

-- Pases: después de emitidos solo se pueden revocar (la firma del QR no cambia).
revoke update on public.pases_acceso from authenticated;
grant update (revocado_en, motivo_revocacion) on public.pases_acceso to authenticated;

-- El contador de recibos es interno.
revoke all on privado.contadores from public, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Funciones de apoyo (SECURITY DEFINER para no caer en recursión de RLS)
-- -----------------------------------------------------------------------------
create function privado.sesion_con_mfa()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

create function privado.tiene_rol(p_rol public.rol_usuario)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.roles_usuario
     where perfil_id = auth.uid() and rol = p_rol and activo
  );
$$;

create function privado.es_administrador()
returns boolean
language sql
stable
set search_path = ''
as $$
  select privado.tiene_rol('administrador') and privado.sesion_con_mfa();
$$;

create function privado.es_junta()
returns boolean
language sql
stable
set search_path = ''
as $$
  select privado.tiene_rol('junta') and privado.sesion_con_mfa();
$$;

-- Administrador o Junta (con MFA): pueden leer la información financiera.
create function privado.es_personal()
returns boolean
language sql
stable
set search_path = ''
as $$
  select privado.es_administrador() or privado.es_junta();
$$;

create function privado.es_guardia()
returns boolean
language sql
stable
set search_path = ''
as $$
  select privado.tiene_rol('guardia');
$$;

-- Procesos internos del servidor: Edge Functions con la clave service_role, o
-- conexiones directas a la base sin sesión de la API (tareas programadas con
-- pg_cron, mantenimiento). Toda petición que llega por la API de Supabase trae
-- un JWT, así que un usuario de la app nunca cae en el segundo caso.
-- Ojo: NO usar current_user aquí; dentro de una función SECURITY DEFINER vale
-- 'postgres' para cualquier usuario.
create function privado.es_proceso_interno()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'role', 'conexion_directa') in ('service_role', 'conexion_directa');
$$;

-- Casas donde el usuario tiene una residencia vigente hoy (hora de Honduras).
create function privado.casas_del_usuario()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.casa_id
    from public.residencias r
   where r.perfil_id = auth.uid()
     and r.fecha_inicio <= privado.hoy_honduras()
     and (r.fecha_fin is null or r.fecha_fin >= privado.hoy_honduras());
$$;

-- ¿La persona indicada vive hoy en alguna de las casas del usuario?
create function privado.comparte_casa(p_perfil uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.residencias r
     where r.perfil_id = p_perfil
       and r.casa_id in (select privado.casas_del_usuario())
       and r.fecha_inicio <= privado.hoy_honduras()
       and (r.fecha_fin is null or r.fecha_fin >= privado.hoy_honduras())
  );
$$;

create function privado.cargo_junta_del_usuario()
returns public.cargo_junta
language sql
stable
security definer
set search_path = ''
as $$
  select cargo_junta from public.roles_usuario
   where perfil_id = auth.uid() and rol = 'junta' and activo;
$$;

-- -----------------------------------------------------------------------------
-- 3. RLS en todas las tablas
-- -----------------------------------------------------------------------------
do $$
declare
  v_tabla text;
begin
  for v_tabla in select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', v_tabla);
  end loop;
end;
$$;

-- Casas ----------------------------------------------------------------------
create policy "Ver casas" on public.casas for select to authenticated
  using (
    (select privado.es_personal()) or (select privado.es_guardia())
    or id in (select privado.casas_del_usuario())
  );
create policy "Administración crea casas" on public.casas for insert to authenticated
  with check ((select privado.es_administrador()));
create policy "Administración edita casas" on public.casas for update to authenticated
  using ((select privado.es_administrador()));

-- Perfiles -------------------------------------------------------------------
create policy "Ver perfiles" on public.perfiles for select to authenticated
  using (
    id = (select auth.uid()) or (select privado.es_personal()) or privado.comparte_casa(id)
  );
create policy "Editar el propio perfil" on public.perfiles for update to authenticated
  using (id = (select auth.uid()) or (select privado.es_administrador()));

-- Roles ----------------------------------------------------------------------
create policy "Ver roles" on public.roles_usuario for select to authenticated
  using (perfil_id = (select auth.uid()) or (select privado.es_personal()));
create policy "Administración asigna roles" on public.roles_usuario for insert to authenticated
  with check ((select privado.es_administrador()));
create policy "Administración edita roles" on public.roles_usuario for update to authenticated
  using ((select privado.es_administrador()));

-- Residencias ----------------------------------------------------------------
create policy "Ver residencias" on public.residencias for select to authenticated
  using (
    perfil_id = (select auth.uid()) or (select privado.es_personal())
    or casa_id in (select privado.casas_del_usuario())
  );
create policy "Administración crea residencias" on public.residencias for insert to authenticated
  with check ((select privado.es_administrador()));
create policy "Administración edita residencias" on public.residencias for update to authenticated
  using ((select privado.es_administrador()));

-- Vehículos ------------------------------------------------------------------
create policy "Ver vehículos" on public.vehiculos for select to authenticated
  using (
    (select privado.es_personal()) or (select privado.es_guardia())
    or casa_id in (select privado.casas_del_usuario())
  );
create policy "Administración registra vehículos" on public.vehiculos for insert to authenticated
  with check ((select privado.es_administrador()));
create policy "Administración edita vehículos" on public.vehiculos for update to authenticated
  using ((select privado.es_administrador()));

-- Conceptos de cobro (tienen montos: el guardia no los ve) --------------------
create policy "Ver conceptos" on public.conceptos_cobro for select to authenticated
  using ((select privado.es_personal()) or exists (select privado.casas_del_usuario()));
create policy "Administración crea conceptos" on public.conceptos_cobro for insert to authenticated
  with check ((select privado.es_administrador()));
create policy "Administración edita conceptos" on public.conceptos_cobro for update to authenticated
  using ((select privado.es_administrador()));

-- Cargos ---------------------------------------------------------------------
create policy "Ver cargos" on public.cargos for select to authenticated
  using ((select privado.es_personal()) or casa_id in (select privado.casas_del_usuario()));
create policy "Administración crea cargos" on public.cargos for insert to authenticated
  with check ((select privado.es_administrador()));
create policy "Administración edita cargos" on public.cargos for update to authenticated
  using ((select privado.es_administrador()));

-- Extractos y movimientos del banco ------------------------------------------
create policy "Ver extractos" on public.extractos_bancarios for select to authenticated
  using ((select privado.es_personal()));
create policy "Administración importa extractos" on public.extractos_bancarios
  for insert to authenticated with check ((select privado.es_administrador()));

create policy "Ver movimientos" on public.movimientos_bancarios for select to authenticated
  using ((select privado.es_personal()));
create policy "Administración importa movimientos" on public.movimientos_bancarios
  for insert to authenticated with check ((select privado.es_administrador()));

-- Pagos ----------------------------------------------------------------------
create policy "Ver pagos" on public.pagos for select to authenticated
  using ((select privado.es_personal()) or casa_id in (select privado.casas_del_usuario()));

-- El residente solo puede reportar una transferencia de SU casa, en revisión.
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
  );
create policy "Administración registra pagos" on public.pagos for insert to authenticated
  with check ((select privado.es_administrador()));
create policy "Administración edita pagos" on public.pagos for update to authenticated
  using ((select privado.es_administrador()));

-- Asignaciones, recibos y descuentos aplicados -------------------------------
create policy "Ver asignaciones" on public.asignaciones_pago for select to authenticated
  using (
    (select privado.es_personal())
    or cargo_id in (
      select c.id from public.cargos c where c.casa_id in (select privado.casas_del_usuario())
    )
  );
create policy "Administración asigna pagos" on public.asignaciones_pago for insert to authenticated
  with check ((select privado.es_administrador()));

create policy "Ver recibos" on public.recibos_oficina for select to authenticated
  using (
    (select privado.es_personal())
    or pago_id in (
      select p.id from public.pagos p where p.casa_id in (select privado.casas_del_usuario())
    )
  );
create policy "Administración emite recibos" on public.recibos_oficina for insert to authenticated
  with check ((select privado.es_administrador()));

create policy "Ver descuentos aplicados" on public.descuentos_aplicados for select to authenticated
  using (
    (select privado.es_personal())
    or cargo_id in (
      select c.id from public.cargos c where c.casa_id in (select privado.casas_del_usuario())
    )
  );
create policy "Administración aplica descuentos" on public.descuentos_aplicados
  for insert to authenticated with check ((select privado.es_administrador()));

-- Reglas de descuento y firmas (el flujo completo va en el H4) ----------------
create policy "Ver reglas de descuento" on public.reglas_descuento for select to authenticated
  using ((select privado.es_personal()));
create policy "Administración crea reglas" on public.reglas_descuento for insert to authenticated
  with check ((select privado.es_administrador()) and creado_por = (select auth.uid()));
create policy "Administración edita reglas" on public.reglas_descuento for update to authenticated
  using ((select privado.es_administrador()));

create policy "Ver casas de reglas" on public.reglas_descuento_casas for select to authenticated
  using ((select privado.es_personal()));
create policy "Administración asigna casas a reglas" on public.reglas_descuento_casas
  for insert to authenticated with check ((select privado.es_administrador()));

create policy "Ver firmas" on public.firmas_descuento for select to authenticated
  using ((select privado.es_personal()));
-- Cada miembro de la Junta firma solo con su propio usuario y su propio cargo.
create policy "Junta firma con su cargo" on public.firmas_descuento for insert to authenticated
  with check (
    (select privado.es_junta())
    and perfil_id = (select auth.uid())
    and cargo_junta = (select privado.cargo_junta_del_usuario())
  );

-- Garita ---------------------------------------------------------------------
create policy "Ver dispositivos" on public.dispositivos_garita for select to authenticated
  using ((select privado.es_personal()) or (select privado.es_guardia()));
create policy "Administración registra dispositivos" on public.dispositivos_garita
  for insert to authenticated with check ((select privado.es_administrador()));
create policy "Administración edita dispositivos" on public.dispositivos_garita
  for update to authenticated using ((select privado.es_administrador()));

create policy "Ver pases" on public.pases_acceso for select to authenticated
  using (
    (select privado.es_personal()) or (select privado.es_guardia())
    or casa_id in (select privado.casas_del_usuario())
  );
create policy "Residente crea pase de visita" on public.pases_acceso for insert to authenticated
  with check (
    casa_id in (select privado.casas_del_usuario())
    and tipo = 'visita'
    and emitido_por = (select auth.uid())
    and revocado_en is null
  );
create policy "Administración crea pases" on public.pases_acceso for insert to authenticated
  with check ((select privado.es_administrador()));
create policy "Revocar pases" on public.pases_acceso for update to authenticated
  using (
    (select privado.es_administrador())
    or (tipo = 'visita' and casa_id in (select privado.casas_del_usuario()))
  );

create policy "Ver eventos de acceso" on public.eventos_acceso for select to authenticated
  using (
    (select privado.es_personal()) or (select privado.es_guardia())
    or casa_id in (select privado.casas_del_usuario())
  );
create policy "Guardia registra eventos" on public.eventos_acceso for insert to authenticated
  with check ((select privado.es_guardia()) and guardia_id = (select auth.uid()));
create policy "Administración revisa eventos" on public.eventos_acceso for update to authenticated
  using ((select privado.es_administrador()));

-- Configuración --------------------------------------------------------------
create policy "Ver configuración" on public.configuracion for select to authenticated
  using (true);
create policy "Administración cambia configuración" on public.configuracion
  for update to authenticated using ((select privado.es_administrador()));

-- Bitácora -------------------------------------------------------------------
create policy "Ver bitácora" on public.bitacora_auditoria for select to authenticated
  using ((select privado.es_personal()));

-- -----------------------------------------------------------------------------
-- 4. Vistas de saldo y mora (security_invoker: respetan el RLS de quien consulta)
-- -----------------------------------------------------------------------------
create view public.saldos_cargos
with (security_invoker = true)
as
select
  c.id as cargo_id,
  c.casa_id,
  c.concepto_id,
  c.periodo,
  c.fecha_vencimiento,
  c.estado,
  c.monto_centavos,
  coalesce(a.aplicado, 0)::integer as aplicado_centavos,
  coalesce(d.descontado, 0)::integer as descontado_centavos,
  case
    when c.estado = 'anulado' then 0
    else greatest(c.monto_centavos - coalesce(a.aplicado, 0) - coalesce(d.descontado, 0), 0)
  end::integer as saldo_centavos,
  (
    c.estado <> 'anulado'
    and c.fecha_vencimiento < privado.hoy_honduras()
    and c.monto_centavos - coalesce(a.aplicado, 0) - coalesce(d.descontado, 0) > 0
  ) as vencido
from public.cargos c
left join lateral (
  select sum(ap.monto_centavos) as aplicado
    from public.asignaciones_pago ap
    join public.pagos p on p.id = ap.pago_id
   where ap.cargo_id = c.id and p.estado = 'aprobado'
) a on true
left join lateral (
  select sum(da.monto_centavos) as descontado
    from public.descuentos_aplicados da
   where da.cargo_id = c.id
) d on true;
comment on view public.saldos_cargos is 'Saldo de cada cargo: monto - pagos aprobados - descuentos.';

create view public.estado_cuenta_casas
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
         where p2.casa_id = ca.id and p2.estado = 'aprobado'
      ), 0) as a_favor
    from public.pagos p
   where p.casa_id = ca.id and p.estado = 'aprobado'
) f on true
-- El guardia ve casas pero no montos: aquí no le sale ninguna fila.
where (select privado.es_personal()) or (select privado.es_proceso_interno())
   or ca.id in (select privado.casas_del_usuario())
group by ca.id, ca.codigo;
comment on view public.estado_cuenta_casas is
  'Resumen por casa: pendiente, vencido (mora) y saldo a favor.';

revoke all on public.saldos_cargos, public.estado_cuenta_casas from anon;
grant select on public.saldos_cargos, public.estado_cuenta_casas to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Directorio de la garita
-- -----------------------------------------------------------------------------
-- El guardia necesita saber quién es el contacto de cada casa y sus placas,
-- pero NO teléfonos ni correos. Por eso no lee la tabla perfiles: usa esta
-- función, que devuelve solo esos datos.
create function public.directorio_garita()
returns table (
  casa_id uuid,
  codigo text,
  bloque text,
  estado public.estado_casa,
  contacto_principal text,
  placas text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (privado.es_guardia() or privado.es_personal() or privado.es_proceso_interno()) then
    raise exception 'Solo la garita y la administración pueden consultar el directorio.'
      using errcode = '42501';
  end if;

  return query
  select
    ca.id,
    ca.codigo,
    ca.bloque,
    ca.estado,
    (
      select pe.nombre_completo
        from public.residencias r
        join public.perfiles pe on pe.id = r.perfil_id
       where r.casa_id = ca.id
         and r.es_contacto_principal
         and r.fecha_inicio <= privado.hoy_honduras()
         and (r.fecha_fin is null or r.fecha_fin >= privado.hoy_honduras())
       order by r.fecha_inicio desc
       limit 1
    ),
    coalesce(
      (select array_agg(v.placa order by v.placa)
         from public.vehiculos v
        where v.casa_id = ca.id and v.activo),
      '{}'
    )
  from public.casas ca
  order by ca.codigo;
end;
$$;
comment on function public.directorio_garita() is
  'Casas con su contacto principal y placas, para la garita. Sin teléfonos ni correos.';

revoke all on function public.directorio_garita() from public, anon;
grant execute on function public.directorio_garita() to authenticated;
