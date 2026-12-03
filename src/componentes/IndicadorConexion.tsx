"use client";

import { useSyncExternalStore } from "react";

function suscribirse(avisar: () => void): () => void {
  window.addEventListener("online", avisar);
  window.addEventListener("offline", avisar);
  return () => {
    window.removeEventListener("online", avisar);
    window.removeEventListener("offline", avisar);
  };
}

function estaEnLinea(): boolean {
  return navigator.onLine;
}

/** Durante la exportación estática no hay navegador: se asume "En línea". */
function estaEnLineaEnServidor(): boolean {
  return true;
}

/** Hook que dice si el dispositivo tiene conexión, y se actualiza solo. */
export function useEnLinea(): boolean {
  return useSyncExternalStore(suscribirse, estaEnLinea, estaEnLineaEnServidor);
}

/**
 * Muestra con claridad si la app está "En línea" o "Sin conexión".
 * La garita lo necesita para saber si está validando contra el servidor o solo
 * localmente (ver CLAUDE.md, sección 6, "Pases QR y garita").
 */
export function IndicadorConexion() {
  const enLinea = useEnLinea();

  return (
    <p
      role="status"
      aria-live="polite"
      className={
        "inline-flex min-h-11 items-center self-start gap-2 rounded-full px-4 text-sm font-medium " +
        (enLinea ? "bg-exito-fondo text-exito-texto" : "bg-alerta-fondo text-alerta-texto")
      }
    >
      <span
        aria-hidden="true"
        className={"size-2.5 rounded-full " + (enLinea ? "bg-exito-texto" : "bg-alerta-texto")}
      />
      {enLinea ? "En línea" : "Sin conexión"}
    </p>
  );
}
