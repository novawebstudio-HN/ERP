import type { Metadata } from "next";
import { BuscadorCasas } from "@/componentes/garita/BuscadorCasas";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";

export const metadata: Metadata = { title: "Buscar" };

export default function BuscarGarita() {
  return (
    <>
      <EncabezadoPagina
        tema="oscuro"
        titulo="Buscar"
        descripcion="Por casa, placa o nombre del contacto."
      />
      <BuscadorCasas />
    </>
  );
}
