// Compila el service worker (src/sw/sw.ts) y le inyecta la lista de archivos
// de out/ que se guardan en el dispositivo para funcionar sin conexión.
// Se ejecuta automáticamente al final de `npm run build`.
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { build } from "esbuild";
import { injectManifest } from "@serwist/build";

const rutaBase = process.env.NEXT_PUBLIC_RUTA_BASE ?? "";
const carpetaSalida = path.resolve("out");
const carpetaTemporal = path.resolve(".sw-temporal");
const swCompilado = path.join(carpetaTemporal, "sw.js");

await rm(carpetaTemporal, { recursive: true, force: true });
await mkdir(carpetaTemporal, { recursive: true });

// 1. Compilar TypeScript -> un solo archivo JS para el navegador.
await build({
  entryPoints: ["src/sw/sw.ts"],
  outfile: swCompilado,
  bundle: true,
  format: "iife",
  target: "es2020",
  minify: true,
  define: {
    "process.env.NEXT_PUBLIC_RUTA_BASE": JSON.stringify(rutaBase),
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
});

// 2. Inyectar la lista de archivos a guardar (precache).
const { count, size, warnings } = await injectManifest({
  swSrc: swCompilado,
  swDest: path.join(carpetaSalida, "sw.js"),
  globDirectory: carpetaSalida,
  globPatterns: ["**/*.{html,js,css,txt,json,webmanifest,woff2,png,svg,ico}"],
  globIgnores: [
    "sw.js",
    "404.html",
    "404/**",
    "_not-found/**",
    // Solo se guardan las fuentes latinas; las demás (cirílico, griego, etc.)
    // el navegador las descarga si algún día se necesitan.
    "**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2",
  ],
  // Los archivos de out/ se publican bajo la ruta base (/ERP en GitHub Pages).
  modifyURLPrefix: { "": `${rutaBase}/` },
  // Los archivos de _next/static ya traen un hash en el nombre.
  dontCacheBustURLsMatching: /\/_next\/static\//,
  maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
});

await rm(carpetaTemporal, { recursive: true, force: true });

for (const aviso of warnings) console.warn(`Aviso: ${aviso}`);
console.log(
  `Service worker listo: out/sw.js (${count} archivos, ${(size / 1024).toFixed(0)} KiB en caché)`,
);
