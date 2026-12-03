import type { Metadata } from "next";
import { BandejaTransferencias } from "@/componentes/admin/BandejaTransferencias";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";

export const metadata: Metadata = { title: "Transferencias por revisar" };

export default function TransferenciasAdmin() {
  return (
    <>
      <EncabezadoPagina
        titulo="Transferencias por revisar"
        descripcion="Comprobantes que subieron los residentes."
      />
      <BandejaTransferencias />
    </>
  );
}
