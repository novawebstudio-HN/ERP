"use client";

import type { ReactNode } from "react";
import { EncabezadoApp } from "@/componentes/acceso/EncabezadoApp";
import { RutaProtegida } from "@/componentes/acceso/RutaProtegida";
import { MenuLateral, type ElementoMenu } from "@/componentes/navegacion/Navegacion";

const OPCIONES: ElementoMenu[] = [
  { href: "/admin/", texto: "Panel", icono: "panel" },
  { href: "/admin/transferencias/", texto: "Transferencias", icono: "bandeja" },
  { href: "/admin/efectivo/", texto: "Efectivo", icono: "efectivo" },
  { href: "/admin/conciliacion/", texto: "Conciliación", icono: "verificado" },
  { href: "/admin/descuentos/", texto: "Descuentos", icono: "descuentos" },
  { href: "/admin/garita/", texto: "Garita", icono: "escanear" },
  { href: "/admin/casas/", texto: "Casas", icono: "inicio" },
  { href: "/admin/personas/", texto: "Personas", icono: "personas" },
  { href: "/admin/conceptos/", texto: "Cobros y ajustes", icono: "pagos" },
  { href: "/admin/reportes/", texto: "Reportes", icono: "reportes" },
  { href: "/admin/cierres/", texto: "Cierre de mes", icono: "lista" },
  { href: "/admin/importar/", texto: "Importar", icono: "registrar" },
  { href: "/admin/bitacora/", texto: "Bitácora", icono: "bitacora" },
];

/**
 * Marco de las pantallas de administración: barra superior y menú lateral
 * (columna en escritorio, fila que se apila en el celular).
 */
export function MarcoAdmin({ children }: { children: ReactNode }) {
  return (
    <RutaProtegida rol="administrador">
      <div className="min-h-dvh">
        <EncabezadoApp rol="administrador" />
        <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 lg:flex-row lg:gap-8">
          <aside className="lg:w-52 lg:shrink-0">
            <MenuLateral elementos={OPCIONES} />
          </aside>
          <main className="flex min-w-0 flex-1 flex-col gap-6">{children}</main>
        </div>
      </div>
    </RutaProtegida>
  );
}
