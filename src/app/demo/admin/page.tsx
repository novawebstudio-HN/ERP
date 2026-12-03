import type { Metadata } from "next";
import { EnlaceBoton } from "@/componentes/ui/Boton";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Insignia } from "@/componentes/ui/Insignia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { casasDemo, recaudadoMesDemoCentavos, transferenciasPorRevisarDemo } from "@/datos-demo";
import { unirClases } from "@/lib/clases";
import { formatearFecha, formatearLempiras } from "@/lib/formato";

export const metadata: Metadata = { title: "Panel de administración" };

export default function PanelAdmin() {
  const alDia = casasDemo.filter((casa) => casa.estado === "al_dia").length;
  const enMora = casasDemo.length - alDia;
  const deudaTotal = casasDemo.reduce((total, casa) => total + casa.saldoCentavos, 0);

  const indicadores = [
    {
      titulo: "Casas",
      valor: String(casasDemo.length),
      detalle: "Registradas",
      clases: "bg-superficie",
    },
    {
      titulo: "Al día",
      valor: String(alDia),
      detalle: `${Math.round((alDia / casasDemo.length) * 100)} % de las casas`,
      clases: "bg-exito-fondo text-exito-texto",
    },
    {
      titulo: "En mora",
      valor: String(enMora),
      detalle: `Deben ${formatearLempiras(deudaTotal)}`,
      clases: "bg-peligro-fondo text-peligro-texto",
    },
    {
      titulo: "Recaudado",
      valor: formatearLempiras(recaudadoMesDemoCentavos),
      detalle: "Diciembre 2026",
      clases: "bg-superficie",
    },
  ];

  return (
    <>
      <EncabezadoPagina
        titulo="Panel"
        descripcion="Resumen de diciembre 2026."
        acciones={
          <EnlaceBoton href="/demo/admin/transferencias/">
            Revisar transferencias ({transferenciasPorRevisarDemo.length})
          </EnlaceBoton>
        }
      />

      <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {indicadores.map((indicador) => (
          <li
            key={indicador.titulo}
            className={unirClases("rounded-2xl border border-borde p-4", indicador.clases)}
          >
            <p className="text-sm font-medium opacity-90">{indicador.titulo}</p>
            <p className="mt-1 font-titulo text-2xl font-bold sm:text-3xl">{indicador.valor}</p>
            <p className="mt-1 text-sm opacity-90">{indicador.detalle}</p>
          </li>
        ))}
      </ul>

      <Tarjeta titulo="Estado por casa" descripcion="Ordenado por código de casa.">
        <div className="-mx-4 overflow-x-auto sm:mx-0">
          <table className="w-full min-w-[640px] text-left">
            <caption className="sr-only">Estado de cuenta de cada casa</caption>
            <thead className="border-b border-borde text-sm text-texto-secundario">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium sm:px-3">
                  Casa
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Contacto principal
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Estado
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Meses pendientes
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Saldo
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Último pago
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {casasDemo.map((casa) => (
                <tr key={casa.codigo}>
                  <th scope="row" className="px-4 py-3 font-titulo text-lg font-bold sm:px-3">
                    {casa.codigo}
                  </th>
                  <td className="px-3 py-3">{casa.contacto}</td>
                  <td className="px-3 py-3">
                    <Insignia estado={casa.estado} />
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{casa.mesesPendientes}</td>
                  <td
                    className={unirClases(
                      "px-3 py-3 text-right font-semibold tabular-nums",
                      casa.saldoCentavos > 0 && "text-peligro-texto",
                    )}
                  >
                    {formatearLempiras(casa.saldoCentavos)}
                  </td>
                  <td className="px-3 py-3 text-texto-secundario">
                    {casa.ultimoPago ? formatearFecha(casa.ultimoPago) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>
    </>
  );
}
