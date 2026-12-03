"use client";

import { useEffect } from "react";
import { rutaBase } from "@/lib/configuracion";

/**
 * Registra el service worker (out/sw.js) que permite instalar la app y usarla
 * sin conexión. Solo se activa en el build de producción: en `next dev` el
 * service worker estorbaría la recarga en caliente.
 */
export function RegistroServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register(`${rutaBase}/sw.js`, { scope: `${rutaBase}/` })
      .catch((error: unknown) => {
        console.error("No se pudo registrar el service worker:", error);
      });
  }, []);

  return null;
}
