"use client";

import { MarcoJunta } from "@/componentes/junta/MarcoJunta";
import { Bitacora } from "@/componentes/reportes/Bitacora";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";

export default function PaginaBitacora() {
  return (
    <MarcoJunta>
      <EncabezadoPagina
        titulo="Bitácora"
        descripcion="Todo lo que se crea o cambia en el sistema, con quién y cuándo."
      />
      <Bitacora />
    </MarcoJunta>
  );
}
