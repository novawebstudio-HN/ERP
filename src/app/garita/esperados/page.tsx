import type { Metadata } from "next";
import { ListaEsperados } from "@/componentes/garita/ListaEsperados";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";

export const metadata: Metadata = { title: "Esperados" };

export default function EsperadosGarita() {
  return (
    <>
      <EncabezadoPagina
        tema="oscuro"
        titulo="Visitas esperadas hoy"
        descripcion="Pases creados por los residentes."
      />
      <ListaEsperados />
    </>
  );
}
