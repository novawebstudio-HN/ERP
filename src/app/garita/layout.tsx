"use client";

import type { ReactNode } from "react";
import { EncabezadoApp } from "@/componentes/acceso/EncabezadoApp";
import { RutaProtegida } from "@/componentes/acceso/RutaProtegida";
import { EstadoSincronizacion } from "@/componentes/garita/EstadoSincronizacion";
import { ProveedorGarita } from "@/componentes/garita/ContextoGarita";
import { NavegacionGarita, type ElementoMenu } from "@/componentes/navegacion/Navegacion";

const FUNCIONES: ElementoMenu[] = [
  { href: "/garita/", texto: "Escanear", icono: "escanear" },
  { href: "/garita/esperados/", texto: "Esperados", icono: "lista" },
  { href: "/garita/buscar/", texto: "Buscar", icono: "buscar" },
  { href: "/garita/registrar/", texto: "Registrar", icono: "registrar" },
];

/** Marco de la garita: tema oscuro, estado de la conexión y pestañas grandes. */
export default function MarcoGarita({ children }: { children: ReactNode }) {
  return (
    <RutaProtegida rol="guardia">
      <ProveedorGarita>
        <div className="tema-garita min-h-dvh bg-garita text-garita-texto">
          <EncabezadoApp rol="guardia" tema="oscuro" />
          <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-4">
            <EstadoSincronizacion />
            <NavegacionGarita elementos={FUNCIONES} />
            {children}
          </main>
        </div>
      </ProveedorGarita>
    </RutaProtegida>
  );
}
