import Link from "next/link";
import type { ReactNode } from "react";
import { IndicadorConexion } from "@/componentes/IndicadorConexion";
import { Logo, Marca } from "@/componentes/ui/Logo";

/**
 * Marco común de las pantallas de entrada, contraseña y verificación.
 * Celular: logo arriba y el formulario en una tarjeta. Escritorio: un panel
 * de la colonia a la izquierda y el formulario a la derecha.
 */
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
    <div className="flex min-h-dvh">
      <aside className="relative hidden w-[42%] max-w-xl flex-col justify-between overflow-hidden bg-primario p-12 text-white lg:flex">
        <Marca className="size-12 rounded-[11px] ring-1 ring-white/25" />
        <div className="relative z-10 flex flex-col gap-3">
          <p className="text-sm font-medium tracking-[0.12em] text-white/70 uppercase">
            Colonia Las Colinas · San Pedro Sula
          </p>
          <p className="max-w-sm font-titulo text-3xl leading-snug font-semibold">
            Cuotas, pagos y acceso de la colonia en un solo lugar.
          </p>
        </div>
        <p className="relative z-10 text-sm text-white/60">Patronato de la Colonia Las Colinas</p>
        {/* Curvas de nivel de fondo, como en la marca. */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 400"
          className="pointer-events-none absolute -right-24 -bottom-16 w-[130%] text-white/[0.07]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <path
              key={i}
              d={`M${-40 + i * 12} ${400} C ${60 + i * 6} ${260 - i * 26}, ${300 - i * 6} ${
                260 - i * 26
              }, ${440 - i * 12} ${400}`}
            />
          ))}
        </svg>
      </aside>

      <main className="flex flex-1 flex-col px-4 py-6 sm:px-8">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="flex min-h-11 items-center lg:invisible">
            <Logo />
          </Link>
          <IndicadorConexion />
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 py-10">
          <header className="flex flex-col gap-1.5">
            <h1 className="text-2xl font-semibold">{titulo}</h1>
            {descripcion && <p className="text-texto-secundario">{descripcion}</p>}
          </header>
          {children}
        </div>

        <p className="text-center text-xs text-texto-secundario">
          Colonia Las Colinas · San Pedro Sula, Honduras
        </p>
      </main>
    </div>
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
