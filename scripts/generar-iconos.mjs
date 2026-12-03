// Genera los íconos de la PWA (public/iconos) a partir de un dibujo SVG.
// Uso: npm run iconos
// Requiere el navegador de Playwright (npx playwright install chromium).
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const carpeta = path.resolve("public/iconos");

/** Dibujo del ícono: la casa sobre las colinas. */
function dibujarIcono({ redondeado }) {
  const esquina = redondeado ? 112 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="${esquina}" fill="#1f6b4f"/>
  <path d="M0 350 Q140 230 270 320 T512 290 V512 H0Z" fill="#3e8c6c"/>
  <path d="M0 410 Q180 310 350 400 T512 380 V512 H0Z" fill="#ddefe6"/>
  <polygon points="184,232 256,168 328,232" fill="#f4f6f3"/>
  <rect x="204" y="226" width="104" height="88" fill="#f4f6f3"/>
  <rect x="242" y="262" width="28" height="52" rx="4" fill="#1f6b4f"/>
</svg>`;
}

const salidas = [
  { archivo: "icono-192.png", tamano: 192, redondeado: true },
  { archivo: "icono-512.png", tamano: 512, redondeado: true },
  // "maskable": sin esquinas, Android le aplica su propia forma.
  { archivo: "icono-maskable-512.png", tamano: 512, redondeado: false },
  // iPhone redondea el ícono por su cuenta.
  { archivo: "apple-touch-icon.png", tamano: 180, redondeado: false },
];

await mkdir(carpeta, { recursive: true });
await writeFile(path.join(carpeta, "icono.svg"), dibujarIcono({ redondeado: true }) + "\n");

const navegador = await chromium.launch();
try {
  for (const { archivo, tamano, redondeado } of salidas) {
    const pagina = await navegador.newPage({
      viewport: { width: tamano, height: tamano },
      deviceScaleFactor: 1,
    });
    const svg = dibujarIcono({ redondeado }).replace(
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
