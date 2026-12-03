import { unirClases } from "@/lib/clases";

export type EstadoInsignia =
  | "al_dia"
  | "en_mora"
  | "pendiente"
  | "en_revision"
  | "aprobado"
  | "rechazado"
  | "valido"
  | "vencido"
  | "adentro";

const estilos: Record<EstadoInsignia, { texto: string; clases: string }> = {
  al_dia: { texto: "Al día", clases: "bg-exito-fondo text-exito-texto" },
  aprobado: { texto: "Aprobado", clases: "bg-exito-fondo text-exito-texto" },
  valido: { texto: "Válido", clases: "bg-exito-fondo text-exito-texto" },
  pendiente: { texto: "Pendiente", clases: "bg-alerta-fondo text-alerta-texto" },
  en_revision: { texto: "En revisión", clases: "bg-info-fondo text-info-texto" },
  adentro: { texto: "Adentro", clases: "bg-info-fondo text-info-texto" },
  en_mora: { texto: "En mora", clases: "bg-peligro-fondo text-peligro-texto" },
  rechazado: { texto: "Rechazado", clases: "bg-peligro-fondo text-peligro-texto" },
  vencido: { texto: "Vencido", clases: "bg-peligro-fondo text-peligro-texto" },
};

interface PropsInsignia {
  estado: EstadoInsignia;
  /** Texto alternativo; por defecto se usa el nombre del estado. */
  texto?: string;
  /** Permite que un texto largo baje de línea (por defecto va en una sola línea). */
  multilinea?: boolean;
  className?: string;
}

/**
 * Insignia de estado. Siempre lleva texto (no solo color) para que se entienda
 * aunque la persona no distinga los colores.
 */
export function Insignia({ estado, texto, multilinea = false, className }: PropsInsignia) {
  const estilo = estilos[estado];
  return (
    <span
      className={unirClases(
        "inline-flex items-center gap-1.5 px-2.5 py-1 text-sm font-medium",
        multilinea ? "rounded-xl" : "rounded-full whitespace-nowrap",
        estilo.clases,
        className,
      )}
    >
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-current" />
      {texto ?? estilo.texto}
    </span>
  );
}
