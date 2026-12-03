/**
 * Textos de las reglas de descuento. Las reglas de negocio (3 firmas, un
 * rechazo la detiene, una regla activa no se edita) viven en la base de datos:
 * supabase/migrations/20261203001100_descuentos.sql.
 */
import { formatearFecha, formatearLempiras } from "./formato";

export type CargoJunta = "presidente" | "secretario" | "tesorero";
export type EstadoRegla = "borrador" | "firmas_pendientes" | "activa" | "rechazada" | "vencida";

export const CARGOS_JUNTA: readonly CargoJunta[] = ["presidente", "secretario", "tesorero"];

export const NOMBRE_CARGO: Record<CargoJunta, string> = {
  presidente: "Presidencia",
  secretario: "Secretaría",
  tesorero: "Tesorería",
};

export const TEXTO_ESTADO_REGLA: Record<EstadoRegla, string> = {
  borrador: "Borrador",
  firmas_pendientes: "Esperando firmas",
  activa: "Activa",
  rechazada: "Rechazada",
  vencida: "Vencida",
};

export function describirValor(regla: {
  tipo: "porcentaje" | "monto_fijo";
  porcentaje: number | null;
  monto_centavos: number | null;
}): string {
  if (regla.tipo === "porcentaje") return `${Number(regla.porcentaje ?? 0)} % de descuento`;
  return `${formatearLempiras(regla.monto_centavos ?? 0)} menos en cada cargo`;
}

export function describirVigencia(desde: string, hasta: string | null): string {
  return hasta
    ? `Del ${formatearFecha(desde)} al ${formatearFecha(hasta)}`
    : `Desde el ${formatearFecha(desde)}, sin fecha final`;
}

export interface Firma {
  cargo_junta: CargoJunta;
  decision: "aprobar" | "rechazar";
  comentario: string | null;
}

/** Cómo va cada cargo de la Junta: aprobó, rechazó o falta. */
export function estadoDeFirmas(
  firmas: readonly Firma[],
): Record<CargoJunta, "aprobar" | "rechazar" | "falta"> {
  const resultado = { presidente: "falta", secretario: "falta", tesorero: "falta" } as Record<
    CargoJunta,
    "aprobar" | "rechazar" | "falta"
  >;
  for (const firma of firmas) resultado[firma.cargo_junta] = firma.decision;
  return resultado;
}

/** Cuántas aprobaciones faltan para activar la regla. */
export function aprobacionesQueFaltan(firmas: readonly Firma[]): number {
  const aprobadas = new Set(
    firmas.filter((f) => f.decision === "aprobar").map((f) => f.cargo_junta),
  );
  return CARGOS_JUNTA.length - aprobadas.size;
}

/** Revisa el porcentaje escrito (1 a 100, hasta 2 decimales). Devuelve el número o null. */
export function leerPorcentaje(texto: string): number | null {
  const limpio = texto.replace(/%/g, "").replace(/,/g, ".").trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(limpio)) return null;
  const valor = Number(limpio);
  return valor > 0 && valor <= 100 ? valor : null;
}
