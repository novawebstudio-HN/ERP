"use client";

import { useState, type FormEvent } from "react";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton, clasesBoton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Icono } from "@/componentes/ui/Icono";
import { QrMuestra } from "@/componentes/ui/QrMuestra";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { pasesActivosDemo, residenteDemo, type PaseDemo } from "@/datos-demo";
import { formatearFechaHora } from "@/lib/formato";

function enlaceWhatsApp(pase: PaseDemo) {
  const texto =
    `Hola ${pase.visitante}, este es tu pase para entrar a la Colonia Las Colinas, casa ${residenteDemo.casa}. ` +
    `Válido del ${formatearFechaHora(pase.desde)} al ${formatearFechaHora(pase.hasta)}. ` +
    `Muéstralo en la garita. (Pase de demostración)`;
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

function VistaPase({ pase, destacado = false }: { pase: PaseDemo; destacado?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
      <QrMuestra semilla={pase.id} tamano={destacado ? 200 : 132} />
      <div className="flex w-full flex-col gap-2">
        <div>
          <p className="text-lg font-semibold">{pase.visitante}</p>
          <p className="text-sm text-texto-secundario">
            {pase.placa ? `Placa ${pase.placa}` : "Sin vehículo"} ·{" "}
            {pase.usoUnico ? "Un solo uso" : "Varios usos"}
          </p>
          <p className="text-sm text-texto-secundario">
            Del {formatearFechaHora(pase.desde)} al {formatearFechaHora(pase.hasta)}
          </p>
        </div>
        <a
          href={enlaceWhatsApp(pase)}
          target="_blank"
          rel="noopener noreferrer"
          className={clasesBoton({
            variante: destacado ? "primario" : "secundario",
            anchoCompleto: true,
          })}
        >
          <Icono nombre="compartir" className="size-5" />
          Compartir por WhatsApp
        </a>
      </div>
    </div>
  );
}

export function PasesVisita() {
  const [paseNuevo, setPaseNuevo] = useState<PaseDemo | null>(null);

  function crear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    const placa = String(datos.get("placa") ?? "")
      .trim()
      .toUpperCase();
    setPaseNuevo({
      id: `pase-nuevo-${Date.now()}`,
      visitante: String(datos.get("visitante") ?? "").trim() || "Visita",
      placa: placa || null,
      desde: `${String(datos.get("desde"))}:00-06:00`,
      hasta: `${String(datos.get("hasta"))}:00-06:00`,
      usoUnico: datos.get("usoUnico") === "si",
    });
  }

  return (
    <>
      <Tarjeta
        titulo="Crear pase de visita"
        descripcion="La garita lo valida aunque no tenga internet."
      >
        <form onSubmit={crear} className="flex flex-col gap-4">
          <Campo etiqueta="Nombre de la visita" name="visitante" autoComplete="off" required />
          <Campo
            etiqueta="Placa del vehículo (opcional)"
            name="placa"
            autoComplete="off"
            placeholder="Ej. PDA 1234"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              etiqueta="Desde"
              name="desde"
              type="datetime-local"
              defaultValue="2026-12-05T14:00"
              required
            />
            <Campo
              etiqueta="Hasta"
              name="hasta"
              type="datetime-local"
              defaultValue="2026-12-05T20:00"
              required
            />
          </div>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              name="usoUnico"
              value="si"
              defaultChecked
              className="size-5 accent-primario"
            />
            Pase de un solo uso
          </label>
          <Boton type="submit" tamano="grande" anchoCompleto>
            Crear pase
          </Boton>
        </form>
      </Tarjeta>

      {paseNuevo && (
        <Tarjeta titulo="Pase listo" className="border-primario">
          <div className="flex flex-col gap-4">
            <Aviso tipo="alerta" anunciar>
              Este QR es de muestra. El pase real va firmado y llega en una próxima etapa.
            </Aviso>
            <VistaPase pase={paseNuevo} destacado />
          </div>
        </Tarjeta>
      )}

      <Tarjeta titulo="Pases activos" descripcion={`Casa ${residenteDemo.casa}`}>
        <ul id="pases-activos" className="scroll-mt-4 divide-y divide-borde">
          {pasesActivosDemo.map((pase) => (
            <li key={pase.id} className="py-4 first:pt-0 last:pb-0">
              <VistaPase pase={pase} />
            </li>
          ))}
        </ul>
      </Tarjeta>
    </>
  );
}
