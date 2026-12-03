"use client";

import type { ReactNode } from "react";
import { EncabezadoApp } from "@/componentes/acceso/EncabezadoApp";
import { RutaProtegida } from "@/componentes/acceso/RutaProtegida";
import { MenuLateral, type ElementoMenu } from "@/componentes/navegacion/Navegacion";

const OPCIONES: ElementoMenu[] = [
  { href: "/junta/", texto: "Resumen", icono: "panel" },
  { href: "/junta/descuentos/", texto: "Descuentos", icono: "descuentos" },
  { href: "/junta/reportes/", texto: "Reportes", icono: "reportes" },
  { href: "/junta/bitacora/", texto: "Bitácora", icono: "bitacora" },
];

/** Marco de la Junta Directiva: barra superior y menú lateral. */
export function MarcoJunta({ children }: { children: ReactNode }) {
  return (
    <RutaProtegida rol="junta">
      <div className="min-h-dvh">
        <EncabezadoApp rol="junta" />
        <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 lg:flex-row lg:gap-8">
          <aside className="lg:w-52 lg:shrink-0">
            <MenuLateral elementos={OPCIONES} etiqueta="Junta Directiva" />
          </aside>
          <main className="flex min-w-0 flex-1 flex-col gap-6">{children}</main>
        </div>
      </div>
    </RutaProtegida>
  );
}
