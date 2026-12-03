import type { NextConfig } from "next";

/**
 * Ruta base donde vive el sitio publicado.
 * - En GitHub Pages el sitio se sirve en /ERP, así que el flujo de despliegue
 *   define NEXT_PUBLIC_RUTA_BASE="/ERP".
 * - En desarrollo local queda vacía y la app vive en la raíz.
 */
const rutaBase = process.env.NEXT_PUBLIC_RUTA_BASE ?? "";

const configuracion: NextConfig = {
  // Exportación estática: GitHub Pages (y Cloudflare Pages) solo sirven archivos.
  // La seguridad de los datos vive en Supabase (RLS) y la lógica de servidor
  // en Edge Functions. Ver docs/arquitectura.md.
  output: "export",
  basePath: rutaBase || undefined,
  // Genera /ruta/index.html para que cualquier servidor estático lo encuentre.
  trailingSlash: true,
  // La optimización de imágenes requiere servidor; no aplica a un sitio estático.
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default configuracion;
