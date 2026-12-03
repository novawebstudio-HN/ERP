"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Aviso } from "@/componentes/ui/Aviso";
import { EnlaceBoton } from "@/componentes/ui/Boton";
import { permisoParaVista, RUTAS, type Rol } from "@/lib/acceso/destino";
import { ProveedorAcceso, useSesion } from "@/lib/acceso/sesion";
import { Cargando } from "./PantallaAcceso";

/**
 * Muestra su contenido solo a quien tiene el rol (y el MFA, si el rol lo exige).
 * Es comodidad para la interfaz: aunque alguien lo saltara, la base de datos no
 * le daría ningún dato, porque las políticas RLS revisan lo mismo.
 */
export function RutaProtegida({ rol, children }: { rol: Rol; children: ReactNode }) {
  const sesion = useSesion();
  const router = useRouter();

  const permiso = sesion.estado === "listo" ? permisoParaVista(sesion.acceso, rol) : null;

  useEffect(() => {
    if (sesion.estado === "sin-sesion" || sesion.estado === "sin-configurar") {
      router.replace(RUTAS.entrada);
    } else if (permiso === "falta-mfa") {
      router.replace(RUTAS.verificacion);
    }
  }, [sesion.estado, permiso, router]);

  if (sesion.estado === "error") {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Aviso tipo="peligro" titulo="No se pudo abrir esta pantalla" anunciar>
          {sesion.mensaje}
        </Aviso>
      </div>
    );
  }

  if (permiso === "sin-rol") {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-4 px-4 py-10">
        <Aviso tipo="alerta" titulo="No tienes acceso a esta sección" anunciar>
          Tu cuenta no tiene permiso para esta vista.
        </Aviso>
        <EnlaceBoton href={RUTAS.entrada}>Ir a mi inicio</EnlaceBoton>
      </div>
    );
  }

  if (sesion.estado !== "listo" || permiso !== "permitido") {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Cargando />
      </div>
    );
  }

  return <ProveedorAcceso acceso={sesion.acceso}>{children}</ProveedorAcceso>;
}
