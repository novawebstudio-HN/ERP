/**
 * Service worker de Las Colinas.
 *
 * Lo compila scripts/construir-service-worker.mjs DESPUÉS de `next build`,
 * porque necesita conocer los archivos finales de out/ para guardarlos en el
 * dispositivo (precache). Así la app abre aunque no haya internet.
 *
 * Importante: aquí NO se guardan respuestas de Supabase. Los datos de pagos o
 * de la casa no deben quedar en la caché del service worker. Lo que la garita
 * necesita sin conexión (revocaciones, usados, eventos pendientes) va en
 * IndexedDB, de forma controlada (src/lib/garita/almacen.ts).
 */
import { Serwist, type PrecacheEntry } from "serwist";

declare const self: ServiceWorkerGlobalScope & {
  __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
};

const rutaBase = process.env.NEXT_PUBLIC_RUTA_BASE ?? "";

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // Con trailingSlash, /ruta/ corresponde al archivo /ruta/index.html.
  precacheOptions: { directoryIndex: "index.html", ignoreURLParametersMatching: [/.*/] },
  skipWaiting: true,
  clientsClaim: true,
  fallbacks: {
    entries: [
      {
        url: `${rutaBase}/sin-conexion/`,
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();
