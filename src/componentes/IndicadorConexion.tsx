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
 * localmente (ver CLAUDE.md, sección 6, "Pases QR y garita"); allí se usa el
 * tamaño "grande". En las demás pantallas es discreto.
 */
export function IndicadorConexion({ tamano = "compacto" }: { tamano?: "compacto" | "grande" }) {
  const enLinea = useEnLinea();
  const grande = tamano === "grande";

  return (
    <p
      role="status"
      aria-live="polite"
      className={
        "inline-flex items-center self-start rounded-md font-medium " +
        (grande ? "min-h-11 gap-2 px-3 text-sm " : "gap-1.5 px-2 py-1 text-xs ") +
        (enLinea ? "bg-exito-fondo text-exito-texto" : "bg-alerta-fondo text-alerta-texto")
      }
    >
      <span
        aria-hidden="true"
        className={
          "rounded-full " +
          (grande ? "size-2.5 " : "size-1.5 ") +
          (enLinea ? "bg-exito-texto" : "bg-alerta-texto")
        }
      />
      {enLinea ? "En línea" : "Sin conexión"}
    </p>
  );
}
