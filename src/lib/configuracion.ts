/**
 * Configuración pública de la app, leída de variables de entorno NEXT_PUBLIC_*.
 *
 * Todo lo que está aquí termina dentro del JavaScript que descarga el navegador,
 * así que NUNCA debe contener secretos. Ver .env.example.
 */

/** Ruta base del sitio ("" en local, "/ERP" en GitHub Pages). */
export const rutaBase = process.env.NEXT_PUBLIC_RUTA_BASE ?? "";

/** Construye una ruta absoluta dentro del sitio, respetando la ruta base. */
export function rutaDelSitio(ruta: string): string {
  const limpia = ruta.startsWith("/") ? ruta : `/${ruta}`;
  return `${rutaBase}${limpia}`;
}
