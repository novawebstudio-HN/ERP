// Genera los íconos de la PWA (public/iconos) a partir de un dibujo SVG.
// Uso: npm run iconos
// Requiere el navegador de Playwright (npx playwright install chromium).
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const carpeta = path.resolve("public/iconos");

/**
 * Dibujo del ícono: el techo de una casa sobre dos curvas de nivel (las
 * colinas). Es el mismo dibujo de src/componentes/ui/Logo.tsx.
 * - redondeado: esquinas propias (favicon y PWA normal).
 * - "maskable": sin esquinas y con el dibujo más pequeño, porque Android
 *   recorta el ícono en círculo o con su propia forma.
 */
function dibujarIcono({ redondeado, maskable = false }) {
  const esquina = redondeado ? 11 : 0;
  const escala = maskable ? 0.72 : 1;
  const desplazamiento = (48 - 48 * escala) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="512" height="512">
  <rect width="48" height="48" rx="${esquina}" fill="#1f6b4f"/>
  <g transform="translate(${desplazamiento} ${desplazamiento}) scale(${escala})" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
    <path d="M14 20.5 24 11.5l10 9" stroke="#fff"/>
    <path d="M9.5 31c4.5-5 9.5-7.5 14.5-7.5S34 26 38.5 31" stroke="#fff"/>
    <path d="M5.5 37.5c5.5-4.5 11.8-6.8 18.5-6.8s13 2.3 18.5 6.8" stroke="#8cc7aa"/>
  </g>
</svg>`;
}

const salidas = [
  { archivo: "icono-192.png", tamano: 192, redondeado: true },
  { archivo: "icono-512.png", tamano: 512, redondeado: true },
  // "maskable": sin esquinas, Android le aplica su propia forma.
  { archivo: "icono-maskable-512.png", tamano: 512, redondeado: false, maskable: true },
  // iPhone redondea el ícono por su cuenta.
  { archivo: "apple-touch-icon.png", tamano: 180, redondeado: false },
];

await mkdir(carpeta, { recursive: true });
await writeFile(path.join(carpeta, "icono.svg"), dibujarIcono({ redondeado: true }) + "\n");

const navegador = await chromium.launch();
try {
  for (const { archivo, tamano, redondeado, maskable } of salidas) {
    const pagina = await navegador.newPage({
      viewport: { width: tamano, height: tamano },
      deviceScaleFactor: 1,
    });
    const svg = dibujarIcono({ redondeado, maskable }).replace(
      'width="512" height="512"',
      `width="${tamano}" height="${tamano}"`,
    );
    await pagina.setContent(
      `<html><body style="margin:0;background:transparent">${svg}</body></html>`,
    );
    await pagina.screenshot({
      path: path.join(carpeta, archivo),
      omitBackground: true,
      clip: { x: 0, y: 0, width: tamano, height: tamano },
    });
    await pagina.close();
    console.log(`Ícono generado: public/iconos/${archivo}`);
  }
} finally {
  await navegador.close();
}
