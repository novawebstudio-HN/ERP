"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Cargando, PantallaAcceso } from "@/componentes/acceso/PantallaAcceso";
import { INICIO_POR_ROL, mfaPendiente, NOMBRE_DEL_ROL, RUTAS } from "@/lib/acceso/destino";
import { useSesion } from "@/lib/acceso/sesion";

/** Para quien tiene más de un rol (por ejemplo, Junta y residente). */
export default function ElegirVista() {
  const sesion = useSesion();
  const router = useRouter();

  useEffect(() => {
    if (sesion.estado === "sin-sesion" || sesion.estado === "sin-configurar") {
      router.replace(RUTAS.entrada);
    } else if (sesion.estado === "listo" && mfaPendiente(sesion.acceso)) {
      router.replace(RUTAS.verificacion);
    }
  }, [sesion, router]);

  return (
    <PantallaAcceso titulo="¿Qué quieres hacer?" descripcion="Tu cuenta tiene más de una vista.">
      {sesion.estado === "listo" ? (
        <ul className="flex flex-col gap-3">
          {sesion.acceso.roles.map((rol) => (
            <li key={rol}>
              <Link
                href={INICIO_POR_ROL[rol]}
                className="flex min-h-16 items-center rounded-2xl border border-borde bg-superficie p-4 text-lg font-semibold hover:border-primario"
              >
                {NOMBRE_DEL_ROL[rol]}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Cargando />
      )}
    </PantallaAcceso>
  );
}
