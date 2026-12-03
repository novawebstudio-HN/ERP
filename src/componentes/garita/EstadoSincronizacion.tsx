"use client";

import { Boton } from "@/componentes/ui/Boton";
import { formatearFechaHora } from "@/lib/formato";
import { useGarita } from "./ContextoGarita";

/** Cuántos registros faltan por enviar y cuándo se sincronizó por última vez. */
export function EstadoSincronizacion() {
  const { enLinea, pendientes, ultima, sincronizando, resultado, sincronizarAhora } = useGarita();

  return (
    <section
      aria-label="Sincronización"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-garita-borde bg-garita-superficie px-4 py-3"
    >
      <div className="text-sm" role="status" aria-live="polite">
        <p className="font-semibold">
          {pendientes === 0
            ? "Todo enviado"
            : `${pendientes} ${pendientes === 1 ? "registro pendiente" : "registros pendientes"} de enviar`}
        </p>
        <p className="text-garita-texto-secundario">
          {!enLinea
            ? "Sin conexión: los pases se validan en este celular y los registros se envían al volver la conexión."
            : ultima
              ? `Actualizado: ${formatearFechaHora(ultima)}`
              : "Todavía no se ha sincronizado este celular."}
        </p>
        {enLinea && resultado?.error && <p className="text-alerta-fondo">{resultado.error}</p>}
        {resultado && resultado.deOtroGuardia > 0 && (
          <p className="text-garita-texto-secundario">
            {resultado.deOtroGuardia} de otro guardia: se envían cuando esa persona entre en este
            celular.
          </p>
        )}
      </div>
      <Boton
        variante="oscuro"
        disabled={!enLinea || sincronizando}
        onClick={() => void sincronizarAhora()}
      >
        {sincronizando ? "Sincronizando…" : "Sincronizar"}
      </Boton>
    </section>
  );
}
