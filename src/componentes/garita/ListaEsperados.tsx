"use client";

import { useState } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { Insignia } from "@/componentes/ui/Insignia";
import { visitasEsperadasDemo, type VisitaEsperadaDemo } from "@/datos-demo";

export function ListaEsperados() {
  const [visitas, setVisitas] = useState<VisitaEsperadaDemo[]>(visitasEsperadasDemo);

  function alternar(id: string) {
    setVisitas((actuales) =>
      actuales.map((visita) =>
        visita.id === id
          ? { ...visita, estado: visita.estado === "esperado" ? "adentro" : "esperado" }
          : visita,
      ),
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {visitas.map((visita) => (
        <li
          key={visita.id}
          className="flex flex-col gap-3 rounded-2xl border border-garita-borde bg-garita-superficie p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-lg font-semibold">{visita.visitante}</p>
              {visita.estado === "adentro" ? (
                <Insignia estado="adentro" />
              ) : (
                <Insignia estado="pendiente" texto="Esperado" />
              )}
            </div>
            <p className="text-garita-texto-secundario">
              Casa <strong className="text-garita-texto">{visita.casa}</strong> ·{" "}
              {visita.placa ? <span className="font-mono">{visita.placa}</span> : "A pie"} ·{" "}
              {visita.horario}
            </p>
          </div>
          <Boton
            variante={visita.estado === "esperado" ? "acento" : "oscuro"}
            onClick={() => alternar(visita.id)}
            className="shrink-0"
          >
            {visita.estado === "esperado" ? "Registrar entrada" : "Registrar salida"}
          </Boton>
        </li>
      ))}
    </ul>
  );
}
