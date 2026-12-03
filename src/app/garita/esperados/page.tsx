"use client";

import { useEffect, useState } from "react";
import { useGarita } from "@/componentes/garita/ContextoGarita";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { formatearFechaHora } from "@/lib/formato";
import { registrarEvento, type PaseEsperado } from "@/lib/garita/almacen";
import { coincide, simplificar } from "@/lib/garita/buscar";
import { useAhora } from "@/lib/usar-ahora";

/** Visitas con pase para hoy. Se puede registrar la entrada aunque no traigan el QR. */
export default function EsperadosGarita() {
  const { bd, guardiaId, enLinea, version, avisarCambio } = useGarita();
  const [esperados, setEsperados] = useState<PaseEsperado[] | null>(null);
  const [usados, setUsados] = useState<Set<string>>(new Set());
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const ahora = useAhora();

  useEffect(() => {
    void Promise.all([bd.esperados.orderBy("valido_desde").toArray(), bd.usados.toArray()]).then(
      ([lista, usadosLista]) => {
        setEsperados(lista);
        setUsados(new Set(usadosLista.map((u) => u.jti)));
      },
    );
  }, [bd, version]);

  const consulta = simplificar(texto);
  const visibles = (esperados ?? []).filter(
    (p) =>
      new Date(p.valido_hasta).getTime() > ahora &&
      coincide(consulta, p.codigo_casa, p.nombre_visita, p.placa),
  );

  async function registrarEntrada(pase: PaseEsperado) {
    await registrarEvento(bd, {
      guardiaId,
      direccion: "entrada",
      casaId: pase.casa_id,
      codigoCasa: pase.codigo_casa,
      descripcion: `Visita: ${pase.nombre_visita ?? "sin nombre"}`,
      paseId: pase.jti,
      usoUnico: pase.uso_unico,
      nota: "Registrada desde la lista de esperados (sin escanear el QR).",
      enLinea,
    });
    setAviso(
      `Entrada registrada: ${pase.nombre_visita ?? "visita"} a la casa ${pase.codigo_casa}.` +
        (enLinea ? "" : " Se enviará al volver la conexión."),
    );
    avisarCambio();
  }

  return (
    <>
      <EncabezadoPagina
        tema="oscuro"
        titulo="Visitas esperadas"
        descripcion="Pases de visita vigentes hoy. La lista se actualiza al sincronizar."
      />
      <Campo
        tema="oscuro"
        etiqueta="Buscar por casa, nombre o placa"
        type="search"
        autoComplete="off"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
      {aviso && (
        <Aviso tipo="exito" anunciar>
          {aviso}
        </Aviso>
      )}
      <ul className="flex flex-col gap-3" aria-label="Visitas esperadas">
        {visibles.map((pase) => {
          const yaEntro = pase.uso_unico && usados.has(pase.jti);
          const empieza = new Date(pase.valido_desde).getTime() > ahora;
          return (
            <li
              key={pase.jti}
              className="flex flex-col gap-2 rounded-xl border border-garita-borde bg-garita-superficie p-4"
            >
              <p className="text-lg font-semibold">
                {pase.nombre_visita} · Casa {pase.codigo_casa}
              </p>
              <p className="text-garita-texto-secundario">
                {pase.placa ? `Placa ${pase.placa} · ` : ""}
                {formatearFechaHora(pase.valido_desde)} a {formatearFechaHora(pase.valido_hasta)}
                {pase.uso_unico ? " · un solo uso" : ""}
              </p>
              {yaEntro ? (
                <p className="font-semibold text-garita-acento">Ya entró</p>
              ) : empieza ? (
                <p className="text-garita-texto-secundario">Todavía no es su hora.</p>
              ) : (
                <Boton
                  variante="acento"
                  className="self-start"
                  onClick={() => void registrarEntrada(pase)}
                  aria-label={`Registrar entrada de ${pase.nombre_visita ?? "la visita"}`}
                >
                  Registrar entrada
                </Boton>
              )}
            </li>
          );
        })}
        {esperados && visibles.length === 0 && (
          <li className="text-garita-texto-secundario">No hay visitas esperadas.</li>
        )}
      </ul>
    </>
  );
}
