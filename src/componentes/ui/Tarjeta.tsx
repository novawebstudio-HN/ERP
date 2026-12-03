import type { ReactNode } from "react";
import { unirClases } from "@/lib/clases";

interface PropsTarjeta {
  titulo?: string;
  descripcion?: string;
  acciones?: ReactNode;
  children?: ReactNode;
  className?: string;
  /** "oscuro" para la garita. */
  tema?: "claro" | "oscuro";
}

export function Tarjeta({
  titulo,
  descripcion,
  acciones,
  children,
  className,
  tema = "claro",
}: PropsTarjeta) {
  const oscuro = tema === "oscuro";
  return (
    <section
      className={unirClases(
        "rounded-2xl border p-4 sm:p-5",
        oscuro ? "border-garita-borde bg-garita-superficie" : "border-borde bg-superficie",
        className,
      )}
    >
      {(titulo || acciones) && (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            {titulo && <h2 className="text-lg font-semibold">{titulo}</h2>}
            {descripcion && (
              <p
                className={unirClases(
                  "mt-0.5 text-sm",
                  oscuro ? "text-garita-texto-secundario" : "text-texto-secundario",
                )}
              >
                {descripcion}
              </p>
            )}
          </div>
          {acciones}
        </div>
      )}
      {children}
    </section>
  );
}
