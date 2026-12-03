/**
 * Reglas para nombrar casas. La nomenclatura real de la colonia todavía no se
 * conoce (docs/decisiones-abiertas.md), así que se aceptan códigos tipo "B-14"
 * o "B-01": letras, números y guiones, como pide la tabla `casas`.
 */

export const MAXIMO_CASAS_POR_LOTE = 500;

const PATRON_CODIGO = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;

/** Quita espacios y pasa a mayúsculas: " b-14 " → "B-14". */
export function normalizarCodigo(texto: string): string {
  return texto.trim().toUpperCase().replace(/\s+/g, "");
}

/** null si el código sirve; si no, el motivo en español. */
export function revisarCodigo(codigo: string): string | null {
  if (!codigo) return "Escribe el código de la casa.";
  if (codigo.length > 20) return "El código es demasiado largo (máximo 20 caracteres).";
  if (!PATRON_CODIGO.test(codigo)) return "Usa solo letras, números y guiones. Ej. B-14.";
  return null;
}

export interface Lote {
  bloque: string;
  desde: number;
  hasta: number;
  /** "B-01" en vez de "B-1". */
  conCero: boolean;
}

export type ResultadoLote = { valido: true; codigos: string[] } | { valido: false; error: string };

/** Genera los códigos de un bloque completo: B-01, B-02 … B-40. */
export function generarCodigos({ bloque, desde, hasta, conCero }: Lote): ResultadoLote {
  const prefijo = normalizarCodigo(bloque);
  if (!prefijo) return { valido: false, error: "Escribe la letra o el nombre del bloque." };
  if (!/^[A-Z0-9]+$/.test(prefijo))
    return { valido: false, error: "El bloque lleva solo letras o números. Ej. B." };
  if (!Number.isInteger(desde) || !Number.isInteger(hasta) || desde < 1 || hasta < 1)
    return { valido: false, error: "Los números de casa deben ser enteros desde 1." };
  if (hasta < desde)
    return { valido: false, error: "El último número debe ser mayor o igual al primero." };
  const cantidad = hasta - desde + 1;
  if (cantidad > MAXIMO_CASAS_POR_LOTE)
    return {
      valido: false,
      error: `Se pueden crear hasta ${MAXIMO_CASAS_POR_LOTE} casas a la vez.`,
    };

  const ancho = conCero ? Math.max(2, String(hasta).length) : 1;
  const codigos = Array.from(
    { length: cantidad },
    (_, i) => `${prefijo}-${String(desde + i).padStart(ancho, "0")}`,
  );
  const malo = codigos.find((codigo) => revisarCodigo(codigo));
  if (malo) return { valido: false, error: revisarCodigo(malo)! };
  return { valido: true, codigos };
}

/** Bloque sugerido a partir del código: "B-14" → "B". */
export function bloqueDelCodigo(codigo: string): string | null {
  const [primero] = codigo.split("-");
  return codigo.includes("-") && primero ? primero : null;
}
