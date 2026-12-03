import type { ReactNode } from "react";
import { unirClases } from "@/lib/clases";

interface PropsEncabezado {
  titulo: string;
  descripcion?: string;
  acciones?: ReactNode;
  tema?: "claro" | "oscuro";
}

export function EncabezadoPagina({
  titulo,
  descripcion,
  acciones,
  tema = "claro",
}: PropsEncabezado) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold sm:text-[1.75rem]">{titulo}</h1>
        {descripcion && (
          <p
            className={unirClases(
              "mt-1",
              tema === "oscuro" ? "text-garita-texto-secundario" : "text-texto-secundario",
            )}
          >
            {descripcion}
          </p>
        )}
      </div>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </header>
  );
}
