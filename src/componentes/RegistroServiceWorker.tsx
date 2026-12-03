"use client";

import { useEffect } from "react";
import { rutaBase } from "@/lib/configuracion";

/**
 * Registra el service worker (out/sw.js) que permite instalar la app y usarla
 * sin conexión. Solo se activa en el build de producción: en `next dev` el
 * service worker estorbaría la recarga en caliente.
 *
 * Actualización automática: cada vez que se abre la app se busca una versión
 * nueva del service worker. Si la hay, se instala, toma el control
 * (skipWaiting + clientsClaim en src/sw/sw.ts) y la página se recarga una sola
 * vez para mostrar la versión publicada, en vez de la copia guardada.
 */
export function RegistroServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    // Si la página no tenía service worker, es la primera instalación: no hace
    // falta recargar. Solo se recarga cuando una versión nueva reemplaza a otra.
    const habiaVersionAnterior = Boolean(navigator.serviceWorker.controller);
    let recargando = false;
    const alCambiarVersion = () => {
      if (!habiaVersionAnterior || recargando) return;
      recargando = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", alCambiarVersion);

    navigator.serviceWorker
      .register(`${rutaBase}/sw.js`, { scope: `${rutaBase}/`, updateViaCache: "none" })
      .then((registro) => registro.update())
      .catch((error: unknown) => {
        console.error("No se pudo registrar o actualizar el service worker:", error);
      });

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", alCambiarVersion);
    };
  }, []);

  return null;
}
