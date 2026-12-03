import type { EstadoInsignia } from "@/componentes/ui/Insignia";
import type { Enumerado } from "@/lib/supabase/tipos";

/** Cómo se muestra cada estado de un pago. */
export const INSIGNIA_PAGO: Record<Enumerado<"estado_pago">, EstadoInsignia> = {
  en_revision: "en_revision",
  aprobado: "aprobado",
  rechazado: "rechazado",
  anulado: "vencido",
};

export const TEXTO_ESTADO_PAGO: Record<Enumerado<"estado_pago">, string> = {
  en_revision: "En revisión",
  aprobado: "Aprobado",
  rechazado: "Rechazado",
  anulado: "Anulado",
};

/** Cómo se muestra cada estado de un cargo. */
export const INSIGNIA_CARGO: Record<Enumerado<"estado_cargo">, EstadoInsignia> = {
  pendiente: "pendiente",
  parcial: "en_revision",
  pagado: "aprobado",
  anulado: "vencido",
};

export const TEXTO_ESTADO_CARGO: Record<Enumerado<"estado_cargo">, string> = {
  pendiente: "Pendiente",
  parcial: "Pago parcial",
  pagado: "Pagado",
  anulado: "Anulado",
};
