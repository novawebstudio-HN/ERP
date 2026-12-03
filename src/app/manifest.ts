import type { MetadataRoute } from "next";
import { rutaBase } from "@/lib/configuracion";

// Necesario para la exportación estática: el manifest se genera en el build.
export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: `${rutaBase}/`,
    name: "Las Colinas — Gestión Residencial",
    short_name: "Las Colinas",
    description: "Pagos, estado de cuenta, pases QR y garita de la Colonia Las Colinas.",
    lang: "es-HN",
    start_url: `${rutaBase}/`,
    scope: `${rutaBase}/`,
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f6f3",
    theme_color: "#1f6b4f",
    icons: [
      { src: `${rutaBase}/iconos/icono-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${rutaBase}/iconos/icono-512.png`, sizes: "512x512", type: "image/png" },
      {
        src: `${rutaBase}/iconos/icono-maskable-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
