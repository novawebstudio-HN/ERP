"use client";

import {
  IndicadoresColonia,
  TablaEstadoCasas,
  useEstadoColonia,
} from "@/componentes/cobros/EstadoColonia";
import { MarcoJunta } from "@/componentes/junta/MarcoJunta";
import { Aviso } from "@/componentes/ui/Aviso";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { useAcceso } from "@/lib/acceso/sesion";

export default function InicioJunta() {
  return (
    <MarcoJunta>
      <VistaJunta />
    </MarcoJunta>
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
