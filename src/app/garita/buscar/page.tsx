"use client";

import { useEffect, useState } from "react";
import { useGarita } from "@/componentes/garita/ContextoGarita";
import { Campo } from "@/componentes/ui/Campo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import type { CasaGarita } from "@/lib/garita/almacen";
import { coincide, simplificar } from "@/lib/garita/buscar";

/**
 * Directorio de la garita: casa, contacto principal y placas. Se guarda en el
 * celular (viene de directorio_garita(), sin montos, teléfonos ni correos), así
 * que se puede buscar sin conexión.
 */
export default function BuscarGarita() {
  const { bd, version } = useGarita();
  const [casas, setCasas] = useState<CasaGarita[] | null>(null);
  const [texto, setTexto] = useState("");

  useEffect(() => {
    void bd.directorio.orderBy("codigo").toArray().then(setCasas);
  }, [bd, version]);

  const consulta = simplificar(texto);
  const resultados = (casas ?? []).filter((casa) =>
    coincide(consulta, casa.codigo, casa.contacto_principal, ...casa.placas),
  );

  return (
    <>
      <EncabezadoPagina
        tema="oscuro"
        titulo="Buscar casa"
        descripcion="Por código de casa, placa o nombre del contacto."
      />
      <Campo
        tema="oscuro"
        etiqueta="Casa, placa o nombre"
        type="search"
        autoComplete="off"
        placeholder="Ej. B-14 o HAB1234"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
      {casas?.length === 0 && (
        <p className="text-garita-texto-secundario">
          El directorio todavía no está en este celular. Conéctalo a internet para descargarlo.
        </p>
      )}
      {casas && casas.length > 0 && (
        <ul className="flex flex-col gap-3" aria-label="Casas encontradas">
          {resultados.map((casa) => (
            <li
              key={casa.casa_id}
              className="rounded-xl border border-garita-borde bg-garita-superficie p-4"
            >
              <p className="font-titulo text-2xl font-semibold">{casa.codigo}</p>
              <p>{casa.contacto_principal || "Sin contacto registrado"}</p>
              <p className="text-garita-texto-secundario">
                {casa.placas.length > 0
                  ? `Placas: ${casa.placas.join(", ")}`
                  : "Sin vehículos registrados"}
              </p>
            </li>
          ))}
          {resultados.length === 0 && (
            <li className="text-garita-texto-secundario">No hay casas que coincidan.</li>
          )}
        </ul>
      )}
    </>
  );
}
