/**
 * Apoyo para las pruebas e2e que usan el Supabase LOCAL (Docker).
 * Los datos vienen de .env.local, que escribe `npm run supabase:entorno`.
 * La clave de servicio solo existe en la máquina local o en el CI: nunca se sube.
 */
import { randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const claveServicio = process.env.SUPABASE_CLAVE_SERVICIO_LOCAL ?? "";
const urlCorreo = process.env.URL_CORREO_LOCAL ?? "";

export const CONTRASENA_PRUEBA = "Prueba.E2E.2026";

export function hayEntornoLocal(): boolean {
  return Boolean(url && claveServicio && urlCorreo && /127\.0\.0\.1|localhost/.test(url));
}

async function servicio(ruta: string, cuerpo?: unknown, metodo = "POST"): Promise<unknown> {
  const respuesta = await fetch(`${url}${ruta}`, {
    method: metodo,
    headers: {
      apikey: claveServicio,
      Authorization: `Bearer ${claveServicio}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const texto = await respuesta.text();
  if (!respuesta.ok) throw new Error(`${metodo} ${ruta} → ${respuesta.status}: ${texto}`);
  return texto ? JSON.parse(texto) : null;
}

export function correoUnico(prefijo: string): string {
  return `${prefijo}-${randomUUID().slice(0, 8)}@lascolinas.test`;
}

interface OpcionesUsuario {
  rol: "residente" | "guardia" | "administrador";
  nombre: string;
  casa?: string;
}

/** Crea una cuenta de prueba nueva (con su rol y casa) para que cada prueba sea independiente. */
export async function crearUsuario({ rol, nombre, casa }: OpcionesUsuario) {
  const correo = correoUnico(rol);
  const usuario = (await servicio("/auth/v1/admin/users", {
    email: correo,
    password: CONTRASENA_PRUEBA,
    email_confirm: true,
    user_metadata: { nombre_completo: nombre },
  })) as { id: string };

  await servicio("/rest/v1/roles_usuario", { perfil_id: usuario.id, rol });

  if (casa) {
    const [fila] = (await servicio(
      `/rest/v1/casas?select=id&codigo=eq.${encodeURIComponent(casa)}`,
      undefined,
      "GET",
    )) as { id: string }[];
    if (!fila) throw new Error(`No existe la casa ${casa} en los datos de prueba`);
    await servicio("/rest/v1/residencias", {
      perfil_id: usuario.id,
      casa_id: fila.id,
      tipo: "propietario",
    });
  }
  return { id: usuario.id, correo, contrasena: CONTRASENA_PRUEBA };
}

/**
 * Invita igual que el panel de Supabase (Authentication → Users → Invite):
 * el enlace del correo regresa a la página principal, no a /nueva-contrasena/.
 */
export async function invitarComoElPanel(correo: string, urlPrincipal: string): Promise<void> {
  await servicio(`/auth/v1/invite?redirect_to=${encodeURIComponent(urlPrincipal)}`, {
    email: correo,
  });
}

/** Espera el correo enviado a `correo` (buzón local Mailpit) y devuelve su enlace. */
export async function enlaceDelCorreo(correo: string): Promise<string> {
  for (let intento = 0; intento < 30; intento++) {
    const busqueda = (await (
      await fetch(`${urlCorreo}/api/v1/search?query=${encodeURIComponent(`to:"${correo}"`)}`)
    ).json()) as { messages: { ID: string }[] };
    const [mensaje] = busqueda.messages;
    if (mensaje) {
      const detalle = (await (await fetch(`${urlCorreo}/api/v1/message/${mensaje.ID}`)).json()) as {
        HTML: string;
        Subject: string;
      };
      const enlace = /href="([^"]*\/auth\/v1\/verify[^"]*)"/.exec(detalle.HTML)?.[1];
      if (!enlace) throw new Error(`El correo "${detalle.Subject}" no trae enlace`);
      return enlace.replaceAll("&amp;", "&");
    }
    await new Promise((listo) => setTimeout(listo, 500));
  }
  throw new Error(`No llegó ningún correo a ${correo}`);
}

type CargoJunta = "presidente" | "secretario" | "tesorero";

/**
 * Pone una cuenta nueva en un cargo de la Junta. Como solo puede haber una
 * persona activa por cargo, desactiva a quien lo tenía y devuelve una función
 * para dejarlo todo como estaba al terminar la prueba.
 */
export async function crearMiembroJunta(cargo: CargoJunta, nombre: string) {
  const anteriores = (await servicio(
    `/rest/v1/roles_usuario?rol=eq.junta&activo=eq.true&cargo_junta=eq.${cargo}`,
    { activo: false },
    "PATCH",
  )) as { id: string }[];
  const correo = correoUnico("junta");
  const usuario = (await servicio("/auth/v1/admin/users", {
    email: correo,
    password: CONTRASENA_PRUEBA,
    email_confirm: true,
    user_metadata: { nombre_completo: nombre },
  })) as { id: string };
  await servicio("/rest/v1/roles_usuario", {
    perfil_id: usuario.id,
    rol: "junta",
    cargo_junta: cargo,
  });

  async function restaurar() {
    await servicio(`/rest/v1/roles_usuario?perfil_id=eq.${usuario.id}`, { activo: false }, "PATCH");
    for (const { id } of anteriores) {
      await servicio(`/rest/v1/roles_usuario?id=eq.${id}`, { activo: true }, "PATCH");
    }
  }
  return { id: usuario.id, correo, contrasena: CONTRASENA_PRUEBA, restaurar };
}

/** Registra la firma de quien ocupa hoy un cargo de la Junta (sin pasar por la pantalla). */
export async function firmarComoJunta(nombreRegla: string, cargo: CargoJunta) {
  const [regla] = (await servicio(
    `/rest/v1/reglas_descuento?select=id&nombre=eq.${encodeURIComponent(nombreRegla)}`,
    undefined,
    "GET",
  )) as { id: string }[];
  const [miembro] = (await servicio(
    `/rest/v1/roles_usuario?select=perfil_id&rol=eq.junta&activo=eq.true&cargo_junta=eq.${cargo}`,
    undefined,
    "GET",
  )) as { perfil_id: string }[];
  if (!regla || !miembro) throw new Error(`No se pudo firmar ${nombreRegla} como ${cargo}`);
  await servicio("/rest/v1/firmas_descuento", {
    regla_id: regla.id,
    cargo_junta: cargo,
    perfil_id: miembro.perfil_id,
    decision: "aprobar",
  });
}

/** Entradas y salidas registradas con un pase (vistas con la clave de servicio). */
export async function eventosDelPase(paseId: string) {
  return (await servicio(
    `/rest/v1/eventos_acceso?select=direccion,sin_conexion,requiere_revision,motivo_revision&pase_id=eq.${paseId}`,
    undefined,
    "GET",
  )) as {
    direccion: string;
    sin_conexion: boolean;
    requiere_revision: boolean;
    motivo_revision: string | null;
  }[];
}
