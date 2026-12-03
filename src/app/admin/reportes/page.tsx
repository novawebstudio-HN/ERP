"use client";

import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { Reportes } from "@/componentes/reportes/Reportes";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";

export default function PaginaReportes() {
  return (
    <MarcoAdmin>
      <EncabezadoPagina
        titulo="Reportes"
        descripcion="Mora, pagos, descuentos y cuadre del mes. Cada reporte se puede descargar en Excel."
      />
      <Reportes />
    </MarcoAdmin>
  );
}
