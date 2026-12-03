"use client";

import { EncabezadoApp } from "@/componentes/acceso/EncabezadoApp";
import { RutaProtegida } from "@/componentes/acceso/RutaProtegida";
import { Aviso } from "@/componentes/ui/Aviso";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { useAcceso } from "@/lib/acceso/sesion";

export default function InicioJunta() {
  return (
    <RutaProtegida rol="junta">
      <div className="min-h-dvh">
        <EncabezadoApp rol="junta" />
        <main className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6">
          <VistaJunta />
        </main>
      </div>
    </RutaProtegida>
  );
}

function VistaJunta() {
  const acceso = useAcceso();
  return (
    <>
      <EncabezadoPagina titulo="Junta Directiva" descripcion={`Bienvenido, ${acceso.nombre}.`} />
      <Aviso tipo="info" titulo="Tu sesión está verificada en dos pasos">
        Aquí vas a firmar (aprobar o rechazar) las reglas de descuento y a ver los reportes y la
        bitácora. Esas funciones se agregan en las próximas etapas.
      </Aviso>
    </>
  );
}
