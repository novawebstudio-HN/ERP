/**
 * Importador de los datos que hoy están en la PC de la administración: casas y
 * residentes, desde una plantilla CSV o Excel (src/lib/excel.ts la lee).
 *
 * Aquí solo se revisa la plantilla y se arma el plan. La pantalla
 * (src/app/admin/importar) crea las casas que faltan y manda la invitación de
 * cada persona con la misma Edge Function que el formulario de invitación, así
 * que las reglas de permisos y la bitácora son las mismas.
 *
 * Saldos o deudas anteriores no se importan: es una decisión abierta (ver
 * docs/decisiones-abiertas.md).
 */
import {
  TIPOS_RESIDENCIA,
  type TipoResidencia,
} from "../../supabase/functions/_compartido/invitacion";

export const COLUMNAS_PLANTILLA = [
  "codigo_casa",
  "bloque",
  "estado_casa",
  "nombre_completo",
  "correo",
  "telefono",
  "tipo_residencia",
  "contacto_principal",
] as const;

type ColumnaPlantilla = (typeof COLUMNAS_PLANTILLA)[number];

/** Plantilla para descargar, con dos filas de ejemplo inventadas. */
export function plantillaCsv(): string {
  return [
    COLUMNAS_PLANTILLA.join(","),
    "B-14,B,ocupada,Nombre de Ejemplo,ejemplo@correo.hn,9999-0000,propietario,si",
    "B-15,B,desocupada,,,,,",
  ].join("\r\n");
}

export interface CasaNueva {
  codigo: string;
  bloque: string | null;
  estado: "ocupada" | "desocupada";
}

export interface PersonaAImportar {
  /** Número de fila en el archivo (la primera fila de datos es la 2). */
  fila: number;
  codigoCasa: string;
  nombreCompleto: string;
  correo: string;
  telefono: string | null;
  tipoResidencia: TipoResidencia;
  esContactoPrincipal: boolean;
}

export interface ErrorDeFila {
  fila: number;
  mensaje: string;
}

export interface PlanImportacion {
  casasNuevas: CasaNueva[];
  casasExistentes: number;
  personas: PersonaAImportar[];
  errores: ErrorDeFila[];
}

/** "Código de casa" → "codigo_de_casa". */
function normalizarEncabezado(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

const SINONIMOS: Record<string, ColumnaPlantilla> = {
  codigo_casa: "codigo_casa",
  codigo: "codigo_casa",
  casa: "codigo_casa",
  codigo_de_casa: "codigo_casa",
  bloque: "bloque",
  estado_casa: "estado_casa",
  estado: "estado_casa",
  nombre_completo: "nombre_completo",
  nombre: "nombre_completo",
  correo: "correo",
  correo_electronico: "correo",
  email: "correo",
  telefono: "telefono",
  celular: "telefono",
  tipo_residencia: "tipo_residencia",
  tipo: "tipo_residencia",
  contacto_principal: "contacto_principal",
  contacto: "contacto_principal",
};

const FORMATO_CODIGO = /^[A-Za-z0-9-]+$/;
const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function siONo(valor: string): boolean | null {
  const v = normalizarEncabezado(valor);
  if (["si", "s", "x", "1", "true", "verdadero"].includes(v)) return true;
  if (["", "no", "n", "0", "false", "falso"].includes(v)) return false;
  return null;
}

/**
 * Revisa la plantilla y arma el plan. `codigosExistentes` son los códigos de
 * casa que ya están en la base (en mayúsculas).
 */
export function analizarPlantilla(
  filas: readonly string[][],
  codigosExistentes: ReadonlySet<string>,
): PlanImportacion {
  const plan: PlanImportacion = { casasNuevas: [], casasExistentes: 0, personas: [], errores: [] };
  if (filas.length === 0) {
    plan.errores.push({ fila: 1, mensaje: "El archivo está vacío." });
    return plan;
  }

  const indices = new Map<ColumnaPlantilla, number>();
  (filas[0] ?? []).forEach((titulo, i) => {
    const columna = SINONIMOS[normalizarEncabezado(titulo)];
    if (columna && !indices.has(columna)) indices.set(columna, i);
  });
  if (!indices.has("codigo_casa")) {
    plan.errores.push({
      fila: 1,
      mensaje: "Falta la columna codigo_casa. Usa la plantilla de ejemplo.",
    });
    return plan;
  }
  const valor = (fila: string[], columna: ColumnaPlantilla) => {
    const i = indices.get(columna);
    return i === undefined ? "" : (fila[i] ?? "").trim();
  };

  const casasVistas = new Map<string, CasaNueva>();
  const contadas = new Set<string>();
  const correos = new Set<string>();
  const contactos = new Set<string>();

  filas.slice(1).forEach((fila, indice) => {
    const numero = indice + 2;
    if (fila.every((v) => v.trim() === "")) return;
    const error = (mensaje: string) => plan.errores.push({ fila: numero, mensaje });

    const codigo = valor(fila, "codigo_casa").toUpperCase();
    if (!codigo) return error("Falta el código de la casa.");
    if (!FORMATO_CODIGO.test(codigo)) {
      return error(`El código «${codigo}» solo puede tener letras, números y guiones.`);
    }

    const estadoTexto = normalizarEncabezado(valor(fila, "estado_casa"));
    if (estadoTexto && !["ocupada", "desocupada"].includes(estadoTexto)) {
      return error("El estado de la casa debe ser «ocupada» o «desocupada».");
    }

    if (codigosExistentes.has(codigo)) {
      if (!contadas.has(codigo)) plan.casasExistentes += 1;
      contadas.add(codigo);
    } else if (!casasVistas.has(codigo)) {
      const casa: CasaNueva = {
        codigo,
        bloque: valor(fila, "bloque") || null,
        estado: estadoTexto === "desocupada" ? "desocupada" : "ocupada",
      };
      casasVistas.set(codigo, casa);
      plan.casasNuevas.push(casa);
    }

    const correo = valor(fila, "correo").toLowerCase();
    const nombre = valor(fila, "nombre_completo");
    if (!correo && !nombre) return; // Solo la casa.
    if (!correo) return error("Falta el correo de la persona (es su usuario para entrar).");
    if (!FORMATO_CORREO.test(correo) || correo.length > 254) {
      return error(`El correo «${correo}» no tiene un formato válido.`);
    }
    if (!nombre) return error("Falta el nombre completo de la persona.");
    if (correos.has(`${correo}|${codigo}`))
      return error("Esta persona ya está en otra fila para la misma casa.");

    const tipoTexto = normalizarEncabezado(valor(fila, "tipo_residencia")) || "propietario";
    if (!(TIPOS_RESIDENCIA as readonly string[]).includes(tipoTexto)) {
      return error("El tipo debe ser «propietario» o «inquilino».");
    }
    const contacto = siONo(valor(fila, "contacto_principal"));
    if (contacto === null) return error("En contacto_principal escribe «sí» o «no».");
    if (contacto && contactos.has(codigo)) {
      return error(`La casa ${codigo} ya tiene otro contacto principal en el archivo.`);
    }

    correos.add(`${correo}|${codigo}`);
    if (contacto) contactos.add(codigo);
    plan.personas.push({
      fila: numero,
      codigoCasa: codigo,
      nombreCompleto: nombre,
      correo,
      telefono: valor(fila, "telefono") || null,
      tipoResidencia: tipoTexto as TipoResidencia,
      esContactoPrincipal: contacto,
    });
  });

  return plan;
}
