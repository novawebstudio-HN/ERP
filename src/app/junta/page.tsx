"use client";

import { EncabezadoApp } from "@/componentes/acceso/EncabezadoApp";
import { RutaProtegida } from "@/componentes/acceso/RutaProtegida";
import {
  IndicadoresColonia,
  TablaEstadoCasas,
  useEstadoColonia,
} from "@/componentes/cobros/EstadoColonia";
import { Aviso } from "@/componentes/ui/Aviso";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { useAcceso } from "@/lib/acceso/sesion";

export default function InicioJunta() {
  return (
    <RutaProtegida rol="junta">
      <div className="min-h-dvh">
        <EncabezadoApp rol="junta" />
        <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6">
          <VistaJunta />
        </main>
      </div>
    </RutaProtegida>
  );
}

/** La Junta ve cómo van los cobros (solo lectura). */
function VistaJunta() {
  const acceso = useAcceso();
  const colonia = useEstadoColonia();
  return (
    <>
      <EncabezadoPagina
        titulo="Junta Directiva"
        descripcion={`Bienvenido, ${acceso.nombre}. Así van los cobros de la colonia.`}
      />
      <IndicadoresColonia datos={colonia} />
      {!!colonia.porRevisar && (
        <Aviso tipo="info">
          La administración tiene{" "}
          {colonia.porRevisar === 1 ? "1 transferencia" : `${colonia.porRevisar} transferencias`}{" "}
          por revisar.
        </Aviso>
      )}
      <TablaEstadoCasas estados={colonia.estados} />
    </>
  );
}
