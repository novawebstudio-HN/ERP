/**
 * Edge Function: firmar-pase
 *
 * Devuelve el token firmado (Ed25519) de un pase QR. Quien llama manda el id
 * del pase; la base decide si lo puede obtener (datos_para_firmar_pase, con el
 * token de quien llama, así se aplican sus permisos).
 *
 * La clave privada está cifrada en Supabase Vault y solo esta función la lee
 * (con la clave service_role). La primera vez que se firma un pase, la función
 * crea el par Ed25519 y lo guarda; la clave pública queda en
 * configuracion.pases_claves_publicas para la garita. Ver docs/garita.md.
 */
import {
  crearParDeClaves,
  firmarPase,
  reclamosDelPase,
  type DatosPase,
  type ParDeClaves,
} from "../_compartido/pase.ts";

const cabecerasCors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function responder(estado: number, cuerpo: Record<string, unknown>): Response {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { ...cabecerasCors, "Content-Type": "application/json; charset=utf-8" },
  });
}

function variable(nombre: string): string {
  const valor = Deno.env.get(nombre);
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}`);
  return valor;
}

async function rpcServicio(funcion: string, cuerpo: Record<string, unknown> = {}) {
  const clave = variable("SUPABASE_SERVICE_ROLE_KEY");
  const respuesta = await fetch(`${variable("SUPABASE_URL")}/rest/v1/rpc/${funcion}`, {
    method: "POST",
    headers: {
      apikey: clave,
      Authorization: `Bearer ${clave}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(cuerpo),
  });
  if (!respuesta.ok) throw new Error(`${funcion}: ${respuesta.status} ${await respuesta.text()}`);
  return (await respuesta.json()) as { clave_publica: string; clave_privada: string }[];
}

// Se guarda en memoria mientras la función siga despierta.
let clavesEnMemoria: ParDeClaves | null = null;

async function obtenerClaves(): Promise<ParDeClaves> {
  if (clavesEnMemoria) return clavesEnMemoria;
  let filas = await rpcServicio("claves_firma_pases");
  if (!filas[0]) {
    const nuevas = await crearParDeClaves();
    // Si otra llamada ganó la carrera, la base devuelve el par que ya quedó.
    filas = await rpcServicio("guardar_claves_firma_pases", {
      p_publica: nuevas.publica,
      p_privada: nuevas.privada,
    });
  }
  const fila = filas[0];
  if (!fila) throw new Error("No se pudieron obtener las claves de firma.");
  clavesEnMemoria = { publica: fila.clave_publica, privada: fila.clave_privada };
  return clavesEnMemoria;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (solicitud) => {
  if (solicitud.method === "OPTIONS") return new Response(null, { headers: cabecerasCors });
  if (solicitud.method !== "POST") return responder(405, { error: "Método no permitido." });

  const autorizacion = solicitud.headers.get("Authorization");
  if (!autorizacion?.startsWith("Bearer ")) {
    return responder(401, { error: "Inicia sesión para continuar." });
  }

  let paseId: unknown;
  try {
    paseId = ((await solicitud.json()) as { pase_id?: unknown })?.pase_id;
  } catch {
    return responder(400, { error: "La solicitud no es JSON válido." });
  }
  if (typeof paseId !== "string" || !UUID.test(paseId)) {
    return responder(400, { error: "Falta el pase." });
  }

  const respuesta = await fetch(`${variable("SUPABASE_URL")}/rest/v1/rpc/datos_para_firmar_pase`, {
    method: "POST",
    headers: {
      apikey: variable("SUPABASE_ANON_KEY"),
      Authorization: autorizacion,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_pase: paseId }),
  });
  const datos = (await respuesta.json().catch(() => null)) as
    DatosPase[] | { code?: string; message?: string } | null;

  if (!respuesta.ok || !Array.isArray(datos) || !datos[0]) {
    const error = Array.isArray(datos) ? null : datos;
    if (error?.code === "22023") return responder(400, { error: error.message });
    if (error?.code === "42501" || respuesta.status === 401) {
      return responder(403, { error: "No puedes obtener este pase." });
    }
    console.error("Error al leer el pase:", respuesta.status, JSON.stringify(datos));
    return responder(500, { error: "No se pudo preparar el pase. Intenta de nuevo." });
  }

  try {
    const claves = await obtenerClaves();
    const token = await firmarPase(reclamosDelPase(datos[0]), claves.privada, claves.publica);
    return responder(200, { token });
  } catch (error) {
    console.error("Error al firmar el pase:", error);
    return responder(500, { error: "No se pudo firmar el pase. Intenta de nuevo." });
  }
});
