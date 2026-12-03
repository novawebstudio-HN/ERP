-- =============================================================================
-- H5 — Pases QR y garita sin conexión
-- =============================================================================
-- Qué agrega:
--   1. Vigencia configurable del pase de residente.
--   2. datos_para_firmar_pase(): la Edge Function "firmar-pase" la llama con el
--      token de quien pide la firma; aquí se decide si puede y con qué datos.
--   3. emitir_pase_residente(): el residente obtiene (o renueva) su propio pase.
--   4. Revisión automática de los eventos que sincroniza la garita: uso repetido
--      de un pase de un solo uso, pase revocado o fuera de vigencia.
--   5. estado_garita(): lo que el celular de la garita guarda para trabajar sin
--      conexión (revocados, usados y visitas esperadas). Sin montos.
--   6. marcar_evento_revisado(): la administración cierra una revisión.
--   7. Al terminar una residencia se revocan los pases de residente de esa persona
--      (al momento y con una tarea diaria).
--
-- La firma Ed25519 se hace en la Edge Function (la clave privada nunca entra a
-- la base ni a la app). La garita verifica la firma con la clave pública.

-- -----------------------------------------------------------------------------
-- 1. Ajustes
-- -----------------------------------------------------------------------------
insert into public.configuracion (clave, valor, descripcion) values (
  'vigencia_pase_residente_dias',
  '30',
  'Días que vale el pase QR del residente. La app lo renueva sola cuando falta poco para vencer.'
);

-- -----------------------------------------------------------------------------
-- 2. Columnas de revisión en los eventos de acceso
-- -----------------------------------------------------------------------------
alter table public.eventos_acceso
  add column motivo_revision text,
  add column revisado_por uuid references public.perfiles (id),
  add column revisado_en timestamptz,
  add column nota_revision text;
comment on column public.eventos_acceso.motivo_revision is
  'Por qué el servidor marcó el evento para revisión al sincronizarlo.';

-- Los eventos no se editan desde la app: la revisión se cierra con
-- marcar_evento_revisado(). Así nadie cambia la hora o la casa de un evento.
drop policy "Administración revisa eventos" on public.eventos_acceso;
revoke update on public.eventos_acceso from authenticated;

create index eventos_entrada_por_pase on public.eventos_acceso (pase_id)
  where direccion = 'entrada';
create index eventos_por_revisar on public.eventos_acceso (ocurrido_en)
  where requiere_revision;

-- -----------------------------------------------------------------------------
-- 3. Datos para firmar un pase
-- -----------------------------------------------------------------------------
create function public.datos_para_firmar_pase(p_pase uuid)
returns table (
  jti uuid,
  casa_id uuid,
  codigo_casa text,
  tipo public.tipo_pase,
  nombre_visita text,
  placa text,
  valido_desde timestamptz,
  valido_hasta timestamptz,
  uso_unico boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pase public.pases_acceso;
begin
  select * into v_pase from public.pases_acceso where id = p_pase;
  if v_pase.id is null then
    raise exception 'El pase no existe.' using errcode = '22023';
  end if;

  -- Puede pedir la firma la administración, o quien vive en la casa del pase.
  -- El pase de residente es personal: solo lo pide su dueño.
  if not (
    privado.es_administrador()
    or (
      v_pase.casa_id in (select privado.casas_del_usuario())
      and (v_pase.tipo = 'visita' or v_pase.emitido_por = auth.uid())
    )
  ) then
    raise exception 'No puedes obtener este pase.' using errcode = '42501';
  end if;

  if v_pase.revocado_en is not null then
    raise exception 'El pase fue revocado.' using errcode = '22023';
  end if;
  if v_pase.valido_hasta <= now() then
    raise exception 'El pase ya venció.' using errcode = '22023';
  end if;

  return query
  select v_pase.id, v_pase.casa_id, c.codigo, v_pase.tipo, v_pase.nombre_visita,
         v_pase.placa, v_pase.valido_desde, v_pase.valido_hasta, v_pase.uso_unico
    from public.casas c
   where c.id = v_pase.casa_id;
end;
$$;
comment on function public.datos_para_firmar_pase(uuid) is
  'Datos del pase que firma la Edge Function firmar-pase, si quien llama puede obtenerlo.';
revoke all on function public.datos_para_firmar_pase(uuid) from public, anon;
grant execute on function public.datos_para_firmar_pase(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Pase del residente
-- -----------------------------------------------------------------------------
-- Devuelve el pase vigente del residente en su casa, o crea uno nuevo si no hay
-- o si vence en menos de 7 días. La mora NO bloquea este pase
-- (bloquear_pase_residente_con_mora = false; decisión abierta n.º 1).
create function public.emitir_pase_residente(p_casa uuid default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_casa uuid := p_casa;
  v_cantidad integer;
  v_dias integer;
  v_pase uuid;
begin
  if auth.uid() is null then
    raise exception 'Necesitas iniciar sesión.' using errcode = '42501';
  end if;

  if v_casa is null then
    select min(c::text)::uuid, count(*)
      into v_casa, v_cantidad
      from privado.casas_del_usuario() c;
    if v_cantidad = 0 then
      raise exception 'No tienes una casa vinculada.' using errcode = '42501';
    elsif v_cantidad > 1 then
      raise exception 'Tienes más de una casa: elige para cuál es el pase.' using errcode = '22023';
    end if;
  elsif v_casa not in (select privado.casas_del_usuario()) then
    raise exception 'Solo puedes pedir el pase de tu propia casa.' using errcode = '42501';
  end if;

  select p.id into v_pase
    from public.pases_acceso p
   where p.casa_id = v_casa
     and p.tipo = 'residente'
     and p.emitido_por = auth.uid()
     and p.revocado_en is null
     and p.valido_desde <= now()
     and p.valido_hasta > now() + interval '7 days'
   order by p.valido_hasta desc
   limit 1;
  if v_pase is not null then
    return v_pase;
  end if;

  select coalesce((valor #>> '{}')::integer, 30) into v_dias
    from public.configuracion where clave = 'vigencia_pase_residente_dias';

  insert into public.pases_acceso (casa_id, tipo, valido_desde, valido_hasta, uso_unico, emitido_por)
  values (v_casa, 'residente', now(), now() + make_interval(days => coalesce(v_dias, 30)), false, auth.uid())
  returning id into v_pase;
  return v_pase;
end;
$$;
comment on function public.emitir_pase_residente(uuid) is
  'Pase QR personal del residente: devuelve el vigente o emite uno nuevo.';
revoke all on function public.emitir_pase_residente(uuid) from public, anon;
grant execute on function public.emitir_pase_residente(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Revisión de los eventos que llegan de la garita
-- -----------------------------------------------------------------------------
create function privado.revisar_evento_acceso()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pase public.pases_acceso;
  v_motivos text[] := array[]::text[];
  v_otras_entradas uuid[];
begin
  -- Lo decide el servidor, no el celular.
  new.sincronizado_en := now();
  new.requiere_revision := false;
  new.motivo_revision := null;
  new.revisado_por := null;
  new.revisado_en := null;
  new.nota_revision := null;

  if new.ocurrido_en > now() + interval '10 minutes' then
    v_motivos := array_append(v_motivos, 'La hora del celular de la garita está adelantada.');
  end if;

  if new.pase_id is not null then
    select * into v_pase from public.pases_acceso where id = new.pase_id;
    -- La casa del evento es siempre la del pase.
    new.casa_id := coalesce(v_pase.casa_id, new.casa_id);

    if v_pase.revocado_en is not null and v_pase.revocado_en <= new.ocurrido_en then
      v_motivos := array_append(v_motivos, 'Se usó un pase revocado.');
    end if;
    if new.ocurrido_en < v_pase.valido_desde - interval '10 minutes'
       or new.ocurrido_en > v_pase.valido_hasta + interval '10 minutes' then
      v_motivos := array_append(v_motivos, 'Se usó el pase fuera de su vigencia.');
    end if;

    if v_pase.uso_unico and new.direccion = 'entrada' then
      -- Uso repetido: dos entradas con un pase de un solo uso (por ejemplo,
      -- dos celulares sin conexión que lo aceptaron). Se marcan todas.
      select array_agg(e.id) into v_otras_entradas
        from public.eventos_acceso e
       where e.pase_id = new.pase_id
         and e.direccion = 'entrada'
         and e.id <> new.id;
      if v_otras_entradas is not null then
        v_motivos := array_append(v_motivos, 'Pase de un solo uso usado más de una vez.');
        update public.eventos_acceso
           set requiere_revision = true,
               motivo_revision = coalesce(motivo_revision || ' ', '')
                 || 'Pase de un solo uso usado más de una vez.',
               revisado_por = null,
               revisado_en = null
         where id = any (v_otras_entradas)
           and coalesce(motivo_revision, '') not like '%Pase de un solo uso usado más de una vez.%';
      end if;
    end if;
  end if;

  if cardinality(v_motivos) > 0 then
    new.requiere_revision := true;
    new.motivo_revision := array_to_string(v_motivos, ' ');
  end if;
  return new;
end;
$$;

create trigger revisar_evento
  before insert on public.eventos_acceso
  for each row execute function privado.revisar_evento_acceso();

-- -----------------------------------------------------------------------------
-- 6. Lo que la garita guarda para trabajar sin conexión
-- -----------------------------------------------------------------------------
create function public.estado_garita()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (privado.es_guardia() or privado.es_personal()) then
    raise exception 'Solo la garita y la administración pueden consultar esto.'
      using errcode = '42501';
  end if;

  return jsonb_build_object(
    'generado_en', now(),
    -- Pases revocados que todavía estarían vigentes.
    'revocados', coalesce((
      select jsonb_agg(p.id)
        from public.pases_acceso p
       where p.revocado_en is not null and p.valido_hasta > now()
    ), '[]'::jsonb),
    -- Pases de un solo uso vigentes que ya entraron.
    'usados', coalesce((
      select jsonb_agg(distinct p.id)
        from public.pases_acceso p
        join public.eventos_acceso e on e.pase_id = p.id and e.direccion = 'entrada'
       where p.uso_unico and p.valido_hasta > now()
    ), '[]'::jsonb),
    -- Visitas esperadas: pases de visita vigentes hoy o que empiezan hoy.
    'esperados', coalesce((
      select jsonb_agg(jsonb_build_object(
               'jti', p.id,
               'casa_id', p.casa_id,
               'codigo_casa', c.codigo,
               'nombre_visita', p.nombre_visita,
               'placa', p.placa,
               'valido_desde', p.valido_desde,
               'valido_hasta', p.valido_hasta,
               'uso_unico', p.uso_unico
             ) order by p.valido_desde)
        from public.pases_acceso p
        join public.casas c on c.id = p.casa_id
       where p.tipo = 'visita'
         and p.revocado_en is null
         and p.valido_hasta > now()
         and p.valido_desde < (privado.hoy_honduras() + 1)::timestamp at time zone 'America/Tegucigalpa'
    ), '[]'::jsonb)
  );
end;
$$;
comment on function public.estado_garita() is
  'Revocados, usados y visitas esperadas para la garita sin conexión. Sin montos.';
revoke all on function public.estado_garita() from public, anon;
grant execute on function public.estado_garita() to authenticated;

-- -----------------------------------------------------------------------------
-- 7. La administración cierra una revisión
-- -----------------------------------------------------------------------------
create function public.marcar_evento_revisado(p_evento uuid, p_nota text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform privado.exigir_administracion();
  perform privado.exigir_motivo(p_nota);

  update public.eventos_acceso
     set requiere_revision = false,
         revisado_por = auth.uid(),
         revisado_en = now(),
         nota_revision = trim(p_nota)
   where id = p_evento and requiere_revision;
  if not found then
    raise exception 'Ese evento no está pendiente de revisión.' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.marcar_evento_revisado(uuid, text) from public, anon;
grant execute on function public.marcar_evento_revisado(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 8. Al terminar una residencia, sus pases de residente dejan de valer
-- -----------------------------------------------------------------------------
-- Revoca los pases de residente cuya persona ya no vive en esa casa. Corre al
-- cambiar una residencia y cada madrugada (por las salidas con fecha futura).
create function privado.revocar_pases_sin_residencia()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revocados integer;
begin
  update public.pases_acceso p
     set revocado_en = now(),
         motivo_revocacion = 'Terminó la residencia en la casa.'
   where p.tipo = 'residente'
     and p.revocado_en is null
     and p.valido_hasta > now()
     and not exists (
       select 1
         from public.residencias r
        where r.casa_id = p.casa_id
          and r.perfil_id = p.emitido_por
          and r.fecha_inicio <= privado.hoy_honduras()
          and (r.fecha_fin is null or r.fecha_fin >= privado.hoy_honduras())
     );
  get diagnostics v_revocados = row_count;
  return v_revocados;
end;
$$;
revoke all on function privado.revocar_pases_sin_residencia() from public, anon, authenticated;

create function privado.revocar_pases_al_cambiar_residencia()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform privado.revocar_pases_sin_residencia();
  return null;
end;
$$;

create trigger revocar_pases_al_cambiar_residencia
  after update of fecha_fin on public.residencias
  for each statement execute function privado.revocar_pases_al_cambiar_residencia();

-- 00:10 en Honduras (06:10 UTC).
select cron.schedule(
  'revocar-pases-sin-residencia',
  '10 6 * * *',
  $$select privado.revocar_pases_sin_residencia()$$
);

-- -----------------------------------------------------------------------------
-- 9. Claves de firma de los pases (Ed25519)
-- -----------------------------------------------------------------------------
-- La clave privada se guarda cifrada en Supabase Vault y SOLO la lee la Edge
-- Function firmar-pase (con la clave service_role). La crea esa misma función
-- la primera vez que firma: nadie la copia a mano ni pasa por la app.
-- Las claves públicas quedan en configuracion.pases_claves_publicas: la garita
-- las guarda en el celular para verificar sin conexión. La primera es la
-- vigente; las siguientes son anteriores que todavía validan pases emitidos.
insert into public.configuracion (clave, valor, descripcion) values (
  'pases_claves_publicas',
  '[]',
  'Claves públicas Ed25519 (valor "x" de la JWK) con que la garita verifica los pases QR. No editar a mano: ver docs/garita.md.'
);

create function public.claves_firma_pases()
returns table (clave_publica text, clave_privada text)
language sql
stable
security definer
set search_path = ''
as $$
  select split_part(s.decrypted_secret, '.', 1), split_part(s.decrypted_secret, '.', 2)
    from vault.decrypted_secrets s
   where s.name = 'pases_clave_firma';
$$;
comment on function public.claves_firma_pases() is
  'Solo para la Edge Function firmar-pase (service_role). Nunca para la app.';
revoke all on function public.claves_firma_pases() from public, anon, authenticated;
grant execute on function public.claves_firma_pases() to service_role;

-- Guarda el par la primera vez. Si otra llamada ya lo guardó, devuelve ese.
create function public.guardar_claves_firma_pases(p_publica text, p_privada text)
returns table (clave_publica text, clave_privada text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_publica !~ '^[A-Za-z0-9_-]{43}$' or p_privada !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'Las claves no tienen el formato Ed25519 esperado.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('pases_clave_firma'));
  if not exists (select 1 from vault.secrets where name = 'pases_clave_firma') then
    perform vault.create_secret(
      p_publica || '.' || p_privada,
      'pases_clave_firma',
      'Clave Ed25519 para firmar los pases QR (pública.privada, base64url).'
    );
    update public.configuracion
       set valor = jsonb_build_array(p_publica) || valor
     where clave = 'pases_claves_publicas';
  end if;
  return query select * from public.claves_firma_pases();
end;
$$;
revoke all on function public.guardar_claves_firma_pases(text, text) from public, anon, authenticated;
grant execute on function public.guardar_claves_firma_pases(text, text) to service_role;
