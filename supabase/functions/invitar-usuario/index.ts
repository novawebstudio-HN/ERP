/**
 * Edge Function: invitar-usuario
 *
 * La administración (con MFA) invita a una persona por correo y, en el mismo
 * paso, le asigna su rol y, si es residente, la vincula con su casa.
 *
 * Seguridad:
 * - Solo responde a la administración con sesión aal2 (se pregunta a la base
 *   con public.puede_administrar(), usando el token de quien llama).
 * - La clave service_role solo se usa para lo que exige Auth: crear la cuenta
 *   y enviar el correo de invitación. El rol y la residencia se guardan con el
 *   token de la administración, así las políticas RLS se aplican y la bitácora
 *   registra quién hizo el cambio.
 * - Nadie puede registrarse por su cuenta (enable_signup = false).
 * - Sin dependencias externas: habla con la API de Supabase usando fetch, así
 *   no se descarga código de terceros al arrancar.
 */
import { validarInvitacion } from "../_compartido/invitacion.ts";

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

interface Credencial {
  apikey: string;
  /** Token que va en Authorization (el de la administración o la clave de servicio). */
  token: string;
}

interface Respuesta {
  ok: boolean;
  estado: number;
  datos: unknown;
  /** Código de Postgres (por ejemplo 23505 = valor repetido), si lo hay. */
  codigo?: string;
}

async function llamar(
  ruta: string,
  credencial: Credencial,
  opciones: { metodo?: string; cuerpo?: unknown; prefer?: string } = {},
): Promise<Respuesta> {
  const respuesta = await fetch(`${variable("SUPABASE_URL")}${ruta}`, {
    method: opciones.metodo ?? "GET",
    headers: {
      apikey: credencial.apikey,
      Authorization: credencial.token,
      "Content-Type": "application/json",
      ...(opciones.prefer ? { Prefer: opciones.prefer } : {}),
    },
    body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
  });
  const texto = await respuesta.text();
  let datos: unknown = null;
  try {
    datos = texto ? JSON.parse(texto) : null;
  } catch {
    datos = texto;
  }
  const codigo =
    datos && typeof datos === "object" && "code" in datos ? String(datos.code) : undefined;
  return { ok: respuesta.ok, estado: respuesta.status, datos, codigo };
}

Deno.serve(async (solicitud) => {
  if (solicitud.method === "OPTIONS") return new Response(null, { headers: cabecerasCors });
  if (solicitud.method !== "POST") return responder(405, { error: "Método no permitido." });

  const autorizacion = solicitud.headers.get("Authorization");
  if (!autorizacion?.startsWith("Bearer ")) {
    return responder(401, { error: "Inicia sesión para continuar." });
  }

  // Con el token de quien llama: todo lo que se haga así pasa por RLS y queda
  // en la bitácora a su nombre.
  const administracion: Credencial = { apikey: variable("SUPABASE_ANON_KEY"), token: autorizacion };
  // Clave de servicio: solo para Auth (crear la cuenta) y para buscar si ya existe.
  const claveServicio = variable("SUPABASE_SERVICE_ROLE_KEY");
  const servicio: Credencial = { apikey: claveServicio, token: `Bearer ${claveServicio}` };

  const permiso = await llamar("/rest/v1/rpc/puede_administrar", administracion, {
    metodo: "POST",
    cuerpo: {},
  });
  if (!permiso.ok || permiso.datos !== true) {
    return responder(403, {
      error: "Solo la administración, con verificación en dos pasos, puede invitar personas.",
    });
  }

  let datos: unknown;
  try {
    datos = await solicitud.json();
  } catch {
    return responder(400, { error: "La solicitud no es JSON válido." });
  }
  const resultado = validarInvitacion((datos ?? {}) as Record<string, unknown>);
  if (!resultado.valida) {
    return responder(400, {
      error: "Revisa los datos de la invitación.",
      errores: resultado.errores,
    });
  }
  const invitacion = resultado.invitacion;

  // Un cargo de la Junta ocupado se revisa ANTES de crear la cuenta, para no
  // dejar personas invitadas sin rol.
  if (invitacion.cargoJunta) {
    const ocupado = await llamar(
      `/rest/v1/roles_usuario?select=perfil_id&activo=is.true` +
        `&cargo_junta=eq.${invitacion.cargoJunta}`,
      administracion,
    );
    const ocupante = Array.isArray(ocupado.datos)
      ? (ocupado.datos[0] as { perfil_id: string } | undefined)
      : undefined;
    if (!ocupado.ok) return responder(500, { error: "No se pudo revisar la Junta Directiva." });
    if (ocupante) {
      return responder(409, { error: "Ese cargo de la Junta ya lo tiene otra persona activa." });
    }
  }

  const busqueda = await llamar(
    `/rest/v1/perfiles?select=id&correo=eq.${encodeURIComponent(invitacion.correo)}`,
    servicio,
  );
  if (!busqueda.ok || !Array.isArray(busqueda.datos)) {
    return responder(500, { error: "No se pudo revisar si la persona ya existe." });
  }

  let perfilId: string;
  let correoEnviado = false;
  const existente = busqueda.datos[0] as { id: string } | undefined;
  if (existente) {
    // La persona ya tiene cuenta: solo se le agrega el rol o la casa.
    perfilId = existente.id;
  } else {
    const retorno = invitacion.urlRetorno
      ? `?redirect_to=${encodeURIComponent(invitacion.urlRetorno)}`
      : "";
    const creada = await llamar(`/auth/v1/invite${retorno}`, servicio, {
      metodo: "POST",
      cuerpo: { email: invitacion.correo, data: { nombre_completo: invitacion.nombreCompleto } },
    });
    const id = (creada.datos as { id?: string } | null)?.id;
    if (!creada.ok || !id) {
      console.error("Error al invitar:", creada.estado, JSON.stringify(creada.datos));
      return responder(502, { error: "No se pudo enviar la invitación. Intenta de nuevo." });
    }
    perfilId = id;
    correoEnviado = true;
  }

  // Rol (si ya lo tenía inactivo, se reactiva).
  const rol = await llamar("/rest/v1/roles_usuario?on_conflict=perfil_id,rol", administracion, {
    metodo: "POST",
    prefer: "resolution=merge-duplicates,return=minimal",
    cuerpo: {
      perfil_id: perfilId,
      rol: invitacion.rol,
      cargo_junta: invitacion.cargoJunta,
      activo: true,
    },
  });
  if (!rol.ok) {
    if (rol.codigo === "23505") {
      return responder(409, {
        error: "Ese cargo de la Junta ya lo tiene otra persona activa.",
        perfilId,
      });
    }
    console.error("Error al asignar el rol:", rol.estado, JSON.stringify(rol.datos));
    return responder(500, { error: "No se pudo asignar el rol.", perfilId });
  }

  // Vínculo con la casa (solo residentes), sin duplicar una residencia vigente.
  if (invitacion.rol === "residente" && invitacion.casaId && invitacion.tipoResidencia) {
    const vigente = await llamar(
      `/rest/v1/residencias?select=id&perfil_id=eq.${perfilId}` +
        `&casa_id=eq.${invitacion.casaId}&fecha_fin=is.null`,
      administracion,
    );
    if (!vigente.ok || !Array.isArray(vigente.datos)) {
      return responder(500, { error: "No se pudo revisar la casa de la persona.", perfilId });
    }
    if (vigente.datos.length === 0) {
      const residencia = await llamar("/rest/v1/residencias", administracion, {
        metodo: "POST",
        prefer: "return=minimal",
        cuerpo: {
          perfil_id: perfilId,
          casa_id: invitacion.casaId,
          tipo: invitacion.tipoResidencia,
          es_contacto_principal: invitacion.esContactoPrincipal,
        },
      });
      if (!residencia.ok) {
        console.error(
          "Error al vincular la casa:",
          residencia.estado,
          JSON.stringify(residencia.datos),
        );
        return responder(500, { error: "No se pudo vincular a la persona con su casa.", perfilId });
      }
    }
  }

  return responder(200, { perfilId, correoEnviado });
});
