"use client";

import { useRouter } from "next/navigation";
import { PantallaAcceso } from "@/componentes/acceso/PantallaAcceso";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { RUTAS } from "@/lib/acceso/destino";
import { cerrarSesion } from "@/lib/acceso/sesion";

export default function SinAcceso() {
  const router = useRouter();
  return (
    <PantallaAcceso titulo="Tu cuenta aún no tiene acceso">
      <Aviso tipo="alerta">
        Tu cuenta existe, pero todavía no tiene un rol asignado. Habla con la administración de la
        colonia para que te vincule con tu casa o tu puesto.
      </Aviso>
      <Boton
        variante="secundario"
        onClick={async () => {
          await cerrarSesion();
          router.replace(RUTAS.entrada);
        }}
      >
        Salir
      </Boton>
    </PantallaAcceso>
  );
}
