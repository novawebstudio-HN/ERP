/**
 * Validación de una invitación. Es TypeScript puro (sin Deno ni Node) para que
 * lo usen la Edge Function `invitar-usuario` y el formulario de la app, y para
 * probarlo con Vitest. La base de datos vuelve a validar todo con sus
 * restricciones y políticas RLS: esto solo da mensajes claros en español.
 */

export const ROLES = ["residente", "guardia", "administrador", "junta"] as const;
export const CARGOS_JUNTA = ["presidente", "secretario", "tesorero"] as const;
export const TIPOS_RESIDENCIA = ["propietario", "inquilino"] as const;

export type Rol = (typeof ROLES)[number];
export type CargoJunta = (typeof CARGOS_JUNTA)[number];
export type TipoResidencia = (typeof TIPOS_RESIDENCIA)[number];

/** Lo que envía la app (JSON). */
export interface DatosInvitacion {
  correo?: unknown;
  nombreCompleto?: unknown;
  rol?: unknown;
  cargoJunta?: unknown;
  casaId?: unknown;
  tipoResidencia?: unknown;
  esContactoPrincipal?: unknown;
  urlRetorno?: unknown;
}

/** Invitación ya validada y normalizada. */
export interface Invitacion {
  correo: string;
  nombreCompleto: string;
  rol: Rol;
  cargoJunta: CargoJunta | null;
  casaId: string | null;
  tipoResidencia: TipoResidencia | null;
  esContactoPrincipal: boolean;
  urlRetorno: string | null;
}

export type CampoInvitacion = keyof Invitacion;

export type ResultadoValidacion =
  | { valida: true; invitacion: Invitacion }
  | { valida: false; errores: Partial<Record<CampoInvitacion, string>> };

const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function esUno<T extends string>(lista: readonly T[], valor: unknown): valor is T {
  return typeof valor === "string" && (lista as readonly string[]).includes(valor);
}

function vacio(valor: unknown): boolean {
  return valor === undefined || valor === null || valor === "";
}

export function validarInvitacion(datos: DatosInvitacion): ResultadoValidacion {
  const errores: Partial<Record<CampoInvitacion, string>> = {};

  const correo = texto(datos.correo).toLowerCase();
  if (!correo) errores.correo = "Escribe el correo de la persona.";
  else if (correo.length > 254 || !FORMATO_CORREO.test(correo))
    errores.correo = "El correo no tiene un formato válido.";

  const nombreCompleto = texto(datos.nombreCompleto).replace(/\s+/g, " ");
  if (nombreCompleto.length < 3) errores.nombreCompleto = "Escribe el nombre completo.";
  else if (nombreCompleto.length > 120)
    errores.nombreCompleto = "El nombre es demasiado largo (máximo 120 letras).";

  const rol = esUno(ROLES, datos.rol) ? datos.rol : null;
  if (!rol) errores.rol = "Elige un rol.";

  let cargoJunta: CargoJunta | null = null;
  if (rol === "junta") {
    if (esUno(CARGOS_JUNTA, datos.cargoJunta)) cargoJunta = datos.cargoJunta;
    else errores.cargoJunta = "Elige el cargo en la Junta Directiva.";
  } else if (!vacio(datos.cargoJunta)) {
    errores.cargoJunta = "Solo la Junta Directiva tiene cargo.";
  }

  let casaId: string | null = null;
  let tipoResidencia: TipoResidencia | null = null;
  if (rol === "residente") {
    const casa = texto(datos.casaId);
    if (FORMATO_UUID.test(casa)) casaId = casa.toLowerCase();
    else errores.casaId = "Elige la casa donde vive.";

    if (esUno(TIPOS_RESIDENCIA, datos.tipoResidencia)) tipoResidencia = datos.tipoResidencia;
    else errores.tipoResidencia = "Indica si es propietario o inquilino.";
  } else if (!vacio(datos.casaId) || !vacio(datos.tipoResidencia)) {
    errores.casaId = "Solo a un residente se le vincula una casa.";
  }

  const esContactoPrincipal = rol === "residente" && datos.esContactoPrincipal === true;

  let urlRetorno: string | null = null;
  if (!vacio(datos.urlRetorno)) {
    try {
      const url = new URL(texto(datos.urlRetorno));
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("protocolo");
      urlRetorno = url.toString();
    } catch {
      errores.urlRetorno = "La dirección de retorno no es válida.";
    }
  }

  if (Object.keys(errores).length > 0 || !rol) return { valida: false, errores };

  return {
    valida: true,
    invitacion: {
      correo,
      nombreCompleto,
      rol,
      cargoJunta,
      casaId,
      tipoResidencia,
      esContactoPrincipal,
      urlRetorno,
    },
  };
}
