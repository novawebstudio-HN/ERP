import type { Metadata } from "next";
import { FormularioComprobante } from "@/componentes/residente/FormularioComprobante";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Insignia } from "@/componentes/ui/Insignia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { cargosMesDemo, historialPagosDemo, nombreMetodo } from "@/datos-demo";
import { formatearFechaHora, formatearLempiras } from "@/lib/formato";

export const metadata: Metadata = { title: "Pagos" };

export default function PagosResidente() {
  const porPagar = cargosMesDemo
    .filter((cargo) => cargo.estado === "pendiente")
    .reduce((total, cargo) => total + cargo.montoCentavos, 0);

  return (
    <>
      <EncabezadoPagina titulo="Pagos" descripcion="Tus cuotas, tus comprobantes y tu historial." />

      <div className="flex items-center justify-between rounded-xl bg-alerta-fondo p-4 text-alerta-texto">
        <p className="font-medium">Por pagar este mes</p>
        <p className="text-2xl font-semibold">{formatearLempiras(porPagar)}</p>
      </div>

      <FormularioComprobante />

      <Tarjeta
        titulo="Historial"
        descripcion="Todos los pagos de la casa, también los de inquilinos anteriores."
      >
        <ul id="historial" className="scroll-mt-4 divide-y divide-borde">
          {historialPagosDemo.map((pago) => (
            <li key={pago.id} className="flex flex-col gap-1 py-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{formatearLempiras(pago.montoCentavos)}</p>
                  <p className="text-sm text-texto-secundario">
                    {nombreMetodo[pago.metodo]} · {pago.referencia}
                  </p>
                  <p className="text-sm text-texto-secundario">{formatearFechaHora(pago.fecha)}</p>
                </div>
                <Insignia estado={pago.estado} />
              </div>
              {pago.detalle && <p className="text-sm text-peligro-texto">{pago.detalle}</p>}
            </li>
          ))}
        </ul>
      </Tarjeta>
    </>
  );
}
