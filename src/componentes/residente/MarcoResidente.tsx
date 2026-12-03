"use client";

import type { ReactNode } from "react";
import { EncabezadoApp } from "@/componentes/acceso/EncabezadoApp";
import { RutaProtegida } from "@/componentes/acceso/RutaProtegida";
import { NavegacionInferior, type ElementoMenu } from "@/componentes/navegacion/Navegacion";

const SECCIONES: ElementoMenu[] = [
  { href: "/residente/", texto: "Inicio", icono: "inicio" },
  { href: "/residente/pagos/", texto: "Pagos", icono: "pagos" },
  { href: "/residente/visitas/", texto: "Visitas", icono: "visitas" },
];

/** Marco de las pantallas del residente (celular primero, barra inferior). */
export function MarcoResidente({ children }: { children: ReactNode }) {
  return (
    <RutaProtegida rol="residente">
      <div className="min-h-dvh pb-24">
        <EncabezadoApp rol="residente" />
        <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6">{children}</main>
        <NavegacionInferior elementos={SECCIONES} />
      </div>
    </RutaProtegida>
  );
}
