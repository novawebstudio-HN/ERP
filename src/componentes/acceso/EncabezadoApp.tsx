"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IndicadorConexion } from "@/componentes/IndicadorConexion";
import { Boton } from "@/componentes/ui/Boton";
import { Icono } from "@/componentes/ui/Icono";
import { unirClases } from "@/lib/clases";
import { NOMBRE_DEL_ROL, RUTAS, type Rol } from "@/lib/acceso/destino";
import { cerrarSesion, useAcceso } from "@/lib/acceso/sesion";

/** Barra superior de la app real: quién entró, en qué vista está y "Salir". */
export function EncabezadoApp({ rol, tema = "claro" }: { rol: Rol; tema?: "claro" | "oscuro" }) {
  const acceso = useAcceso();
  const router = useRouter();
  const [saliendo, setSaliendo] = useState(false);
  const oscuro = tema === "oscuro";

  async function salir() {
    setSaliendo(true);
    await cerrarSesion();
    router.replace(RUTAS.entrada);
  }

  return (
    <header
      className={unirClases(
        "border-b",
        oscuro ? "border-garita-borde bg-garita-superficie" : "border-borde bg-superficie",
      )}
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-2">
        <div className="flex min-w-0 flex-col">
          <Link
            href={RUTAS.entrada}
            className={unirClases(
              "font-titulo text-lg font-bold",
              oscuro ? "text-garita-texto" : "text-primario",
            )}
          >
            Las Colinas
          </Link>
          <p
            className={unirClases(
              "truncate text-sm",
              oscuro ? "text-garita-texto-secundario" : "text-texto-secundario",
            )}
          >
            {NOMBRE_DEL_ROL[rol]} · {acceso.nombre}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <IndicadorConexion />
          {acceso.roles.length > 1 && (
            <Link
              href={RUTAS.elegirVista}
              className={unirClases(
                "flex min-h-11 items-center rounded-xl px-3 font-semibold",
                oscuro ? "text-garita-acento" : "text-primario hover:bg-primario-suave",
              )}
            >
              Cambiar vista
            </Link>
          )}
          <Boton variante={oscuro ? "oscuro" : "secundario"} onClick={salir} disabled={saliendo}>
            <Icono nombre="salir" className="size-5" />
            {saliendo ? "Saliendo…" : "Salir"}
          </Boton>
        </div>
      </div>
    </header>
  );
}
