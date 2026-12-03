import type { Metadata } from "next";
import { EscanerQr } from "@/componentes/garita/EscanerQr";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";

export const metadata: Metadata = { title: "Garita" };

export default function EscanearGarita() {
  return (
    <>
      <EncabezadoPagina tema="oscuro" titulo="Escanear pase" />
      <EscanerQr />
    </>
  );
}
