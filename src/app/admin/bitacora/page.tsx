"use client";

import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { Bitacora } from "@/componentes/reportes/Bitacora";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";

export default function PaginaBitacora() {
  return (
    <MarcoAdmin>
      <EncabezadoPagina
        titulo="Bitácora"
        descripcion="Todo lo que se crea o cambia en el sistema, con quién y cuándo."
      />
      <Bitacora />
    </MarcoAdmin>
  );
}
