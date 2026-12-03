import type { Metadata } from "next";
import { IndicadorConexion } from "@/componentes/IndicadorConexion";

export const metadata: Metadata = { title: "Sin conexión" };

/**
 * Página de respaldo: el service worker la muestra cuando se pide una página
 * que no está guardada en el dispositivo y no hay internet.
 */
export default function SinConexion() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 py-10">
      <h1 className="text-3xl font-semibold text-primario">Sin conexión</h1>
      <IndicadorConexion tamano="grande" />
      <p className="text-lg text-texto-secundario">
        Esta página todavía no está guardada en el dispositivo. Cuando vuelva el internet se cargará
        normalmente.
      </p>
    </main>
  );
}
