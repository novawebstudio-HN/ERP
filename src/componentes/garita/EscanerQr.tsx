"use client";

import { useState } from "react";
import { useEnLinea } from "@/componentes/IndicadorConexion";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Icono } from "@/componentes/ui/Icono";
import { lecturaQrDemo } from "@/datos-demo";
import { formatearFechaHora } from "@/lib/formato";

type Paso = "esperando" | "leido" | "registrado";

export function EscanerQr() {
  const [paso, setPaso] = useState<Paso>("esperando");
  const enLinea = useEnLinea();

  if (paso === "esperando") {
    return (
      <>
        <div
          className="relative mx-auto flex aspect-square w-full max-w-sm items-center justify-center overflow-hidden rounded-2xl bg-black"
          aria-label="Vista de la cámara (simulada)"
          role="img"
        >
          <div className="absolute inset-10">
            <span className="absolute top-0 left-0 size-12 rounded-tl-2xl border-t-4 border-l-4 border-garita-acento" />
            <span className="absolute top-0 right-0 size-12 rounded-tr-2xl border-t-4 border-r-4 border-garita-acento" />
            <span className="absolute bottom-0 left-0 size-12 rounded-bl-2xl border-b-4 border-l-4 border-garita-acento" />
            <span className="absolute right-0 bottom-0 size-12 rounded-br-2xl border-r-4 border-b-4 border-garita-acento" />
          </div>
          <p className="px-16 text-center text-garita-texto-secundario">
            Apunte la cámara al código QR del visitante
          </p>
        </div>
        <Boton variante="acento" tamano="grande" anchoCompleto onClick={() => setPaso("leido")}>
          <Icono nombre="escanear" />
          Simular lectura de un QR
        </Boton>
        <p className="text-center text-sm text-garita-texto-secundario">
          En la versión real se usa la cámara y la firma del pase se verifica en el teléfono, aunque
          no haya internet.
        </p>
      </>
    );
  }

  return (
    <>
      <section
        aria-labelledby="resultado-lectura"
        className="rounded-2xl border-4 border-garita-acento bg-garita-superficie p-5"
      >
        <div className="flex items-center gap-3 text-garita-acento">
          <Icono nombre="verificado" className="size-10" />
          <h2 id="resultado-lectura" className="text-3xl font-semibold">
            Pase válido
          </h2>
        </div>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-lg">
          <dt className="text-garita-texto-secundario">Visita</dt>
          <dd className="font-semibold">{lecturaQrDemo.visitante}</dd>
          <dt className="text-garita-texto-secundario">Casa</dt>
          <dd className="font-semibold">{lecturaQrDemo.casa}</dd>
          <dt className="text-garita-texto-secundario">Placa</dt>
          <dd className="font-semibold">{lecturaQrDemo.placa}</dd>
          <dt className="text-garita-texto-secundario">Vence</dt>
          <dd>{formatearFechaHora(lecturaQrDemo.hasta)}</dd>
          <dt className="text-garita-texto-secundario">Uso</dt>
          <dd>{lecturaQrDemo.usoUnico ? "Un solo uso" : "Varios usos"}</dd>
        </dl>
      </section>

      {paso === "leido" ? (
        <div className="grid grid-cols-2 gap-3">
          <Boton variante="oscuro" tamano="grande" onClick={() => setPaso("esperando")}>
            Cancelar
          </Boton>
          <Boton variante="acento" tamano="grande" onClick={() => setPaso("registrado")}>
            Registrar entrada
          </Boton>
        </div>
      ) : (
        <>
          <Aviso tipo="exito" titulo="Entrada registrada" anunciar>
            {lecturaQrDemo.visitante} entró a la casa {lecturaQrDemo.casa}.{" "}
            {enLinea
              ? "Quedó guardada en el sistema."
              : "Quedó guardada en este teléfono y se enviará cuando vuelva la conexión."}
          </Aviso>
          <Boton
            variante="acento"
            tamano="grande"
            anchoCompleto
            onClick={() => setPaso("esperando")}
          >
            Escanear otro pase
          </Boton>
        </>
      )}
    </>
  );
}
