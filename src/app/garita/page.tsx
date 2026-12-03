"use client";

import { useEffect, useState } from "react";
import { EncabezadoApp } from "@/componentes/acceso/EncabezadoApp";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { RutaProtegida } from "@/componentes/acceso/RutaProtegida";
import { Aviso } from "@/componentes/ui/Aviso";
import { Campo } from "@/componentes/ui/Campo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import type { BaseDeDatos } from "@/lib/supabase/tipos";

type CasaDirectorio = BaseDeDatos["public"]["Functions"]["directorio_garita"]["Returns"][number];

export default function InicioGarita() {
  return (
    <RutaProtegida rol="guardia">
      <div className="tema-garita min-h-dvh bg-garita text-garita-texto">
        <EncabezadoApp rol="guardia" tema="oscuro" />
        <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
          <DirectorioGarita />
        </main>
      </div>
    </RutaProtegida>
  );
}

function simplificar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\s-]+/g, "");
}

/**
 * Directorio de la garita: casa, contacto principal y placas. Viene de la
 * función directorio_garita(), que nunca entrega montos, teléfonos ni correos.
 */
function DirectorioGarita() {
  const [casas, setCasas] = useState<CasaDirectorio[] | null>(null);
  const [error, setError] = useState(false);
  const [texto, setTexto] = useState("");

  useEffect(() => {
    void obtenerClienteSupabase()
      .rpc("directorio_garita")
      .then(({ data, error: errorConsulta }) => {
        if (errorConsulta) setError(true);
        else setCasas([...data].sort((a, b) => a.codigo.localeCompare(b.codigo)));
      });
  }, []);

  const consulta = simplificar(texto);
  const resultados = (casas ?? []).filter(
    (casa) =>
      !consulta ||
      simplificar(casa.codigo).includes(consulta) ||
      simplificar(casa.contacto_principal ?? "").includes(consulta) ||
      casa.placas.some((placa) => simplificar(placa).includes(consulta)),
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
      {error && (
        <Aviso tipo="peligro" anunciar>
          No se pudo cargar el directorio. Revisa la conexión.
        </Aviso>
      )}
      {!casas && !error && <Cargando />}
      {casas && (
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
      <p className="text-sm text-garita-texto-secundario">
        El escáner de pases QR (también sin conexión) se agrega en la etapa de la garita.
      </p>
    </>
  );
}
