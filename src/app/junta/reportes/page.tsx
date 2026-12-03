"use client";

import { MarcoJunta } from "@/componentes/junta/MarcoJunta";
import { Reportes } from "@/componentes/reportes/Reportes";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";

export default function PaginaReportes() {
  return (
    <MarcoJunta>
      <EncabezadoPagina
        titulo="Reportes"
        descripcion="Mora, pagos, descuentos y cuadre del mes. Cada reporte se puede descargar en Excel."
      />
      <Reportes />
    </MarcoJunta>
  );
}
