"use client";

import { useState } from "react";
import { Campo } from "@/componentes/ui/Campo";
import { casasDemo } from "@/datos-demo";

/** Busca por código de casa, placa o nombre. El guardia NO ve montos ni estado de pagos. */
export function BuscadorCasas() {
  const [texto, setTexto] = useState("");
  const consulta = texto.trim().toLowerCase().replace(/\s+/g, "");

  const resultados = consulta
    ? casasDemo.filter(
        (casa) =>
          casa.codigo.toLowerCase().replace("-", "").includes(consulta.replace("-", "")) ||
          casa.contacto.toLowerCase().replace(/\s+/g, "").includes(consulta) ||
          casa.placas.some((placa) => placa.toLowerCase().replace(/\s+/g, "").includes(consulta)),
      )
    : casasDemo;

  return (
    <>
      <Campo
        tema="oscuro"
        etiqueta="Casa, placa o nombre"
        type="search"
        value={texto}
        onChange={(evento) => setTexto(evento.target.value)}
        placeholder="Ej. B-14 o PDJ 1414"
        autoComplete="off"
        className="min-h-14 text-lg"
      />
      <p role="status" className="text-sm text-garita-texto-secundario">
        {resultados.length === 1 ? "1 resultado" : `${resultados.length} resultados`}
      </p>
      <ul className="flex flex-col gap-2">
        {resultados.map((casa) => (
          <li
            key={casa.codigo}
            className="flex items-center justify-between gap-3 rounded-xl border border-garita-borde bg-garita-superficie p-4"
          >
            <div>
              <p className="font-titulo text-2xl font-semibold">{casa.codigo}</p>
              <p className="text-garita-texto-secundario">{casa.contacto}</p>
            </div>
            <div className="text-right">
              {casa.placas.length > 0 ? (
                casa.placas.map((placa) => (
                  <p key={placa} className="font-mono font-semibold">
                    {placa}
                  </p>
                ))
              ) : (
                <p className="text-sm text-garita-texto-secundario">Sin placas</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
