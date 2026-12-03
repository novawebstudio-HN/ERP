import Link from "next/link";
import type { ReactNode } from "react";
import { IndicadorConexion } from "@/componentes/IndicadorConexion";

/** Marco común de las pantallas de entrada, contraseña y verificación. */
export function PantallaAcceso({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion?: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-3">
        <Link href="/" className="font-titulo text-xl font-bold text-primario">
          Las Colinas
        </Link>
        <h1 className="text-3xl font-bold">{titulo}</h1>
        {descripcion && <p className="text-lg text-texto-secundario">{descripcion}</p>}
        <IndicadorConexion />
      </header>
      {children}
    </main>
  );
}

/** Mensaje mientras se revisa la sesión. */
export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <p role="status" className="text-texto-secundario">
      {texto}
    </p>
  );
}
