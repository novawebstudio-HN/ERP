import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "./globals.css";
import { RegistroServiceWorker } from "@/componentes/RegistroServiceWorker";
import { rutaBase } from "@/lib/configuracion";

export const metadata: Metadata = {
  title: {
    default: "Las Colinas",
    template: "%s · Las Colinas",
  },
  description: "Sistema de gestión residencial de la Colonia Las Colinas, San Pedro Sula.",
  applicationName: "Las Colinas",
  icons: {
    icon: [
      { url: `${rutaBase}/iconos/icono.svg`, type: "image/svg+xml" },
      { url: `${rutaBase}/iconos/icono-192.png`, sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: `${rutaBase}/iconos/apple-touch-icon.png`, sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: "Las Colinas",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#1f6b4f",
  width: "device-width",
  initialScale: 1,
};

export default function DisenoRaiz({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-HN">
      <body className="min-h-dvh antialiased">
        {children}
        <RegistroServiceWorker />
      </body>
    </html>
  );
}
