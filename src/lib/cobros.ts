/**
 * Utilidades de cobros que usa la interfaz. Las reglas de dinero (asignación a
 * los cargos más antiguos, saldo a favor, recibos, anulaciones) viven en la
 * base de datos (supabase/migrations/20261203001000_cobros.sql); aquí solo se
 * preparan datos para mostrarlos o enviarlos.
 */
import { formatearFecha, formatearLempiras } from "./formato";

/** Tipos de archivo aceptados como comprobante (deben coincidir con el bucket). */
export const TIPOS_COMPROBANTE = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
] as const;

/** Tamaño máximo del comprobante: 10 MB (igual que el bucket). */
export const TAMANO_MAXIMO_COMPROBANTE = 10 * 1024 * 1024;

/**
 * Referencia sugerida para la transferencia: código de la casa sin guiones,
 * año y mes. B-14 en diciembre de 2026 → "B14-2026-12".
 */
export function referenciaSugerida(codigoCasa: string, fecha: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    timeZone: "America/Tegucigalpa",
  }).formatToParts(fecha);
  const anio = partes.find((p) => p.type === "year")?.value ?? "";
  const mes = partes.find((p) => p.type === "month")?.value ?? "";
  return `${codigoCasa.replace(/[^A-Za-z0-9]/g, "").toUpperCase()}-${anio}-${mes}`;
}

/**
 * Convierte lo que la persona escribe ("1,234.50", "L 450", "450.5") a
 * centavos enteros. Devuelve null si no es un monto válido y mayor que cero.
 */
export function lempirasACentavos(texto: string): number | null {
  const limpio = texto
    .replace(/^\s*L\.?\s*/i, "")
    .replace(/,/g, "")
    .trim();
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null;
  const [enteros, decimales = ""] = limpio.split(".");
  const centavos = Number(enteros) * 100 + Number(decimales.padEnd(2, "0"));
  if (!Number.isSafeInteger(centavos) || centavos <= 0) return null;
  return centavos;
}

/** Centavos a texto editable sin símbolo: 45000 → "450.00". */
export function centavosATexto(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

/** Revisa el archivo del comprobante antes de subirlo. Devuelve el error o null. */
export function revisarComprobante(archivo: { type: string; size: number }): string | null {
  if (!(TIPOS_COMPROBANTE as readonly string[]).includes(archivo.type)) {
    return "El comprobante debe ser una foto (JPG, PNG, WEBP o HEIC) o un PDF.";
  }
  if (archivo.size > TAMANO_MAXIMO_COMPROBANTE) {
    return "El archivo pesa más de 10 MB. Toma una foto más liviana o una captura de pantalla.";
  }
  return null;
}

/**
 * Ruta del comprobante dentro del bucket privado: `<casa_id>/<fecha>-<aleatorio>.<ext>`.
 * La primera carpeta debe ser la casa: así lo exige la política de Storage.
 */
export function rutaComprobante(casaId: string, nombreArchivo: string, aleatorio: string): string {
  const extension = /\.([A-Za-z0-9]{1,5})$/.exec(nombreArchivo)?.[1]?.toLowerCase() ?? "jpg";
  const fecha = new Date().toISOString().slice(0, 10);
  return `${casaId}/${fecha}-${aleatorio}.${extension}`;
}

export interface EstadoCasa {
  en_mora: boolean | null;
  pendiente_centavos: number | null;
  vencido_centavos: number | null;
}

export interface ResumenColonia {
  casas: number;
  alDia: number;
  enMora: number;
  vencidoCentavos: number;
  pendienteCentavos: number;
}

/** Indicadores del panel a partir del estado de cuenta de cada casa. */
export function resumirColonia(estados: readonly EstadoCasa[]): ResumenColonia {
  const enMora = estados.filter((e) => e.en_mora).length;
  return {
    casas: estados.length,
    alDia: estados.length - enMora,
    enMora,
    vencidoCentavos: estados.reduce((total, e) => total + (e.vencido_centavos ?? 0), 0),
    pendienteCentavos: estados.reduce((total, e) => total + (e.pendiente_centavos ?? 0), 0),
  };
}

/** Primer día del mes actual en Honduras, como "AAAA-MM-01". */
export function inicioDelMes(fecha: Date = new Date()): string {
  const texto = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "America/Tegucigalpa",
  }).format(fecha);
  return `${texto.slice(0, 7)}-01`;
}

/** Texto del recibo de efectivo, para imprimir o enviar por WhatsApp o correo. */
export function textoRecibo(recibo: {
  numero: number;
  casa: string;
  montoCentavos: number;
  fecha: string | Date;
  nota?: string | null;
}): string {
  const numero = String(recibo.numero).padStart(6, "0");
  return [
    "Colonia Las Colinas — Recibo de pago en efectivo",
    `Recibo N.º ${numero}`,
    `Casa: ${recibo.casa}`,
    `Monto: ${formatearLempiras(recibo.montoCentavos)}`,
    `Fecha: ${formatearFecha(recibo.fecha)}`,
    ...(recibo.nota ? [`Nota: ${recibo.nota}`] : []),
    "Gracias por su pago.",
  ].join("\n");
}

/** Enlace para compartir un texto por WhatsApp (la persona elige el contacto). */
export function enlaceWhatsApp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

/** Enlace para enviar un texto por correo. */
export function enlaceCorreo(asunto: string, texto: string): string {
  return `mailto:?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`;
}

export const NOMBRE_METODO: Record<string, string> = {
  transferencia: "Transferencia",
  efectivo_oficina: "Efectivo en oficina",
  tarjeta: "Tarjeta",
};

/** Traduce los errores que lanzan las funciones de cobro de la base de datos. */
export function mensajeDeErrorCobro(error: { code?: string; message?: string }): string {
  if (error.code === "22023" && error.message) return error.message;
  if (error.code === "42501") {
    return "No tienes permiso para hacer esto. Vuelve a entrar con la verificación en dos pasos.";
  }
  return "No se pudo completar. Revisa tu conexión e intenta de nuevo.";
}
