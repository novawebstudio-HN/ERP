import type { Metadata } from "next";
import { PasesVisita } from "@/componentes/residente/PasesVisita";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";

export const metadata: Metadata = { title: "Visitas" };

export default function VisitasResidente() {
  return (
    <>
      <EncabezadoPagina
        titulo="Visitas"
        descripcion="Crea pases QR para tus visitas y compártelos por WhatsApp."
      />
      <PasesVisita />
    </>
  );
}
