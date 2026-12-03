"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icono, type NombreIcono } from "@/componentes/ui/Icono";
import { unirClases } from "@/lib/clases";

export interface ElementoMenu {
  href: string;
  texto: string;
  icono: NombreIcono;
}

function normalizar(ruta: string) {
  return ruta.length > 1 ? ruta.replace(/\/+$/, "") : ruta;
}

/** La primera opción de cada menú (la raíz del rol) solo se marca si es la ruta exacta. */
function useRutaActiva(elementos: ElementoMenu[]) {
  const actual = normalizar(usePathname() ?? "/");
  return (href: string) => {
    const destino = normalizar(href);
    if (destino === normalizar(elementos[0]?.href ?? "")) return actual === destino;
    return actual === destino || actual.startsWith(`${destino}/`);
  };
}

/** Barra inferior del residente (móvil primero). */
export function NavegacionInferior({ elementos }: { elementos: ElementoMenu[] }) {
  const esActiva = useRutaActiva(elementos);
  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-borde bg-superficie pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-xl">
        {elementos.map((elemento) => {
          const activa = esActiva(elemento.href);
          return (
            <li key={elemento.href} className="flex-1">
              <Link
                href={elemento.href}
                aria-current={activa ? "page" : undefined}
                className={unirClases(
                  "flex min-h-16 flex-col items-center justify-center gap-1 text-sm font-medium",
                  activa ? "text-primario" : "text-texto-secundario hover:text-texto",
                )}
              >
                <Icono nombre={elemento.icono} />
                {elemento.texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Pestañas grandes de la garita (tema oscuro). */
export function NavegacionGarita({ elementos }: { elementos: ElementoMenu[] }) {
  const esActiva = useRutaActiva(elementos);
  return (
    <nav aria-label="Funciones de la garita">
      <ul className="grid grid-cols-4 gap-2">
        {elementos.map((elemento) => {
          const activa = esActiva(elemento.href);
          return (
            <li key={elemento.href}>
              <Link
                href={elemento.href}
                aria-current={activa ? "page" : undefined}
                className={unirClases(
                  "flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border px-1 text-center text-sm font-semibold",
                  activa
                    ? "border-garita-acento bg-garita-acento text-garita"
                    : "border-garita-borde bg-garita-superficie text-garita-texto hover:border-garita-acento",
                )}
              >
                <Icono nombre={elemento.icono} />
                {elemento.texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Menú lateral de administración: columna en escritorio, fila que se apila en el celular. */
export function MenuLateral({
  elementos,
  etiqueta = "Administración",
}: {
  elementos: ElementoMenu[];
  etiqueta?: string;
}) {
  const esActiva = useRutaActiva(elementos);
  return (
    <nav aria-label={etiqueta}>
      <ul className="flex flex-wrap gap-1 lg:flex-col">
        {elementos.map((elemento) => {
          const activa = esActiva(elemento.href);
          return (
            <li key={elemento.href}>
              <Link
                href={elemento.href}
                aria-current={activa ? "page" : undefined}
                className={unirClases(
                  "flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium",
                  activa ? "bg-primario text-white" : "text-texto hover:bg-primario-suave",
                )}
              >
                <Icono nombre={elemento.icono} className="size-5" />
                {elemento.texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
