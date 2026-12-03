/**
 * Formatos de montos y fechas para Honduras.
 *
 * Los montos se guardan SIEMPRE como centavos de lempira (enteros) para no
 * perder precisión con decimales. Solo se convierten a texto al mostrarlos.
 */

const ZONA_HORARIA = "America/Tegucigalpa";

/**
 * Una fecha sin hora ("2026-12-10") se interpreta como mediodía en Honduras,
 * para que no se corra al día anterior al convertirla de UTC.
 */
function aFecha(fecha: string | Date): Date {
  if (typeof fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return new Date(`${fecha}T12:00:00-06:00`);
  }
  return new Date(fecha);
}

/** Convierte centavos a texto: 123450 → "L 1,234.50". */
export function formatearLempiras(centavos: number): string {
  if (!Number.isSafeInteger(centavos)) {
    throw new Error(`El monto debe ser un número entero de centavos y se recibió: ${centavos}`);
  }
  const signo = centavos < 0 ? "-" : "";
  const absoluto = Math.abs(centavos);
  const lempiras = Math.floor(absoluto / 100);
  const fraccion = String(absoluto % 100).padStart(2, "0");
  const conMiles = String(lempiras).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${signo}L ${conMiles}.${fraccion}`;
}

/** Fecha corta en español de Honduras: "10 dic 2026". */
export function formatearFecha(fecha: string | Date): string {
  return new Intl.DateTimeFormat("es-HN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: ZONA_HORARIA,
  }).format(aFecha(fecha));
}

/** Fecha y hora: "10 dic 2026, 3:30 p. m.". */
export function formatearFechaHora(fecha: string | Date): string {
  return new Intl.DateTimeFormat("es-HN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: ZONA_HORARIA,
  }).format(aFecha(fecha));
}

/** Nombre del mes con año: "diciembre 2026". */
export function formatearPeriodo(fecha: string | Date): string {
  return new Intl.DateTimeFormat("es-HN", {
    month: "long",
    year: "numeric",
    timeZone: ZONA_HORARIA,
  }).format(aFecha(fecha));
}
