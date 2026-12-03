import type { Metadata } from "next";
import { FormularioSinAnuncio } from "@/componentes/garita/FormularioSinAnuncio";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";

export const metadata: Metadata = { title: "Visita sin anuncio" };

export default function RegistrarGarita() {
  return (
    <>
      <EncabezadoPagina
        tema="oscuro"
        titulo="Visita sin anuncio"
        descripcion="Para visitas que llegan sin pase QR."
      />
      <FormularioSinAnuncio />
    </>
  );
}
