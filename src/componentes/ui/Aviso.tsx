import type { ReactNode } from "react";
import { unirClases } from "@/lib/clases";

export type TipoAviso = "info" | "exito" | "alerta" | "peligro";

const clases: Record<TipoAviso, string> = {
  info: "bg-info-fondo text-info-texto",
  exito: "bg-exito-fondo text-exito-texto",
  alerta: "bg-alerta-fondo text-alerta-texto",
  peligro: "bg-peligro-fondo text-peligro-texto",
};

interface PropsAviso {
  tipo?: TipoAviso;
  titulo?: string;
  children?: ReactNode;
  className?: string;
  /** true si el aviso aparece como respuesta a una acción y debe leerse en voz alta. */
  anunciar?: boolean;
}

export function Aviso({
  tipo = "info",
  titulo,
  children,
  className,
  anunciar = false,
}: PropsAviso) {
  return (
    <div
      role={anunciar ? (tipo === "peligro" ? "alert" : "status") : undefined}
      className={unirClases("rounded-xl px-4 py-3", clases[tipo], className)}
    >
      {titulo && <p className="font-semibold">{titulo}</p>}
      {children && <div className={titulo ? "mt-1" : undefined}>{children}</div>}
    </div>
  );
}
