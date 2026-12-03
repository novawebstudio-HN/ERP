"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { Aviso } from "@/componentes/ui/Aviso";
import { Campo } from "@/componentes/ui/Campo";
import { Insignia } from "@/componentes/ui/Insignia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { inicioDelMes, resumirColonia } from "@/lib/cobros";
import { formatearLempiras, formatearPeriodo } from "@/lib/formato";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import type { FilaVista } from "@/lib/supabase/tipos";

export type EstadoCuentaCasa = FilaVista<"estado_cuenta_casas">;

export interface DatosColonia {
  estados: EstadoCuentaCasa[] | null;
  recaudadoCentavos: number | null;
  porRevisar: number | null;
  error: boolean;
  recargar: () => void;
}

/**
 * Estado de cuenta de todas las casas, lo recaudado este mes y las
 * transferencias por revisar. Lo usan la administración y la Junta (RLS: solo
 * el personal con MFA recibe las filas de todas las casas).
 */
export function useEstadoColonia(): DatosColonia {
  const [version, setVersion] = useState(0);
  const [estados, setEstados] = useState<EstadoCuentaCasa[] | null>(null);
  const [recaudadoCentavos, setRecaudado] = useState<number | null>(null);
  const [porRevisar, setPorRevisar] = useState<number | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const cliente = obtenerClienteSupabase();
    const desde = `${inicioDelMes()}T00:00:00-06:00`;
    void Promise.all([
      cliente.from("estado_cuenta_casas").select("*").order("codigo"),
      cliente
        .from("pagos")
        .select("monto_centavos")
        .eq("estado", "aprobado")
        .gte("revisado_en", desde),
      cliente
        .from("pagos")
        .select("id", { count: "exact", head: true })
        .eq("estado", "en_revision"),
    ]).then(([cuentas, pagosDelMes, revision]) => {
      if (cuentas.error || pagosDelMes.error || revision.error) {
        setError(true);
        return;
      }
      setError(false);
      setEstados(cuentas.data);
      setRecaudado(pagosDelMes.data.reduce((total, p) => total + p.monto_centavos, 0));
      setPorRevisar(revision.count ?? 0);
    });
  }, [version]);

  const recargar = useCallback(() => setVersion((v) => v + 1), []);
  return { estados, recaudadoCentavos, porRevisar, error, recargar };
}

/** Indicadores principales: casas, al día, en mora y recaudado del mes. */
export function IndicadoresColonia({ datos }: { datos: DatosColonia }) {
  if (datos.error) {
    return (
      <Aviso tipo="peligro" anunciar>
        No se pudo cargar el estado de la colonia. Revisa tu conexión e intenta de nuevo.
      </Aviso>
    );
  }
  if (!datos.estados) return <Cargando />;
  const resumen = resumirColonia(datos.estados);
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Indicadores de la colonia">
      <Indicador titulo="Casas" valor={String(resumen.casas)} />
      <Indicador titulo="Al día" valor={String(resumen.alDia)} tono="exito" />
      <Indicador titulo="En mora" valor={String(resumen.enMora)} tono="peligro" />
      <Indicador
        titulo={`Recaudado en ${formatearPeriodo(inicioDelMes())}`}
        valor={formatearLempiras(datos.recaudadoCentavos ?? 0)}
      />
      <Indicador
        titulo="Vencido por cobrar"
        valor={formatearLempiras(resumen.vencidoCentavos)}
        className="col-span-2"
      />
      <Indicador
        titulo="Total por cobrar"
        valor={formatearLempiras(resumen.pendienteCentavos)}
        className="col-span-2"
      />
    </dl>
  );
}

function Indicador({
  titulo,
  valor,
  tono,
  className,
}: {
  titulo: string;
  valor: string;
  tono?: "exito" | "peligro";
  className?: string;
}) {
  const color =
    tono === "exito" ? "text-exito-texto" : tono === "peligro" ? "text-peligro-texto" : "";
  return (
    <div className={`rounded-xl border border-borde bg-superficie p-4 ${className ?? ""}`}>
      <dt className="text-sm text-texto-secundario">{titulo}</dt>
      <dd className={`mt-1 font-titulo text-2xl font-semibold ${color}`}>{valor}</dd>
    </div>
  );
}

/**
 * Tabla de estado por casa, con búsqueda y filtro de mora. Si se pasa
 * `rutaDetalle`, el código de cada casa enlaza a su estado de cuenta.
 */
export function TablaEstadoCasas({
  estados,
  rutaDetalle,
}: {
  estados: EstadoCuentaCasa[] | null;
  rutaDetalle?: string;
}) {
  const [busqueda, setBusqueda] = useState("");
  const [soloMora, setSoloMora] = useState(false);

  const filas = useMemo(() => {
    const texto = busqueda.trim().toUpperCase();
    return (estados ?? []).filter(
      (e) => (!soloMora || e.en_mora) && (!texto || (e.codigo ?? "").includes(texto)),
    );
  }, [estados, busqueda, soloMora]);

  return (
    <Tarjeta titulo="Estado por casa">
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="w-full sm:w-56">
          <Campo
            etiqueta="Buscar casa"
            autoComplete="off"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-primario"
            checked={soloMora}
            onChange={(e) => setSoloMora(e.target.checked)}
          />
          Solo casas en mora
        </label>
      </div>
      {!estados && <Cargando />}
      {estados && filas.length === 0 && (
        <p className="text-texto-secundario">No hay casas que coincidan.</p>
      )}
      {filas.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left">
            <thead className="border-b border-borde text-sm text-texto-secundario">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Casa
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Por pagar
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Vencido
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  A favor
                </th>
                <th scope="col" className="py-2 font-medium">
                  Estado
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {filas.map((fila) => (
                <tr key={fila.casa_id}>
                  <th scope="row" className="py-2 pr-3 font-semibold">
                    {rutaDetalle ? (
                      <Link
                        href={`${rutaDetalle}?codigo=${encodeURIComponent(fila.codigo ?? "")}`}
                        className="inline-flex min-h-11 items-center text-primario underline"
                      >
                        {fila.codigo}
                      </Link>
                    ) : (
                      fila.codigo
                    )}
                  </th>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {formatearLempiras(fila.pendiente_centavos ?? 0)}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {formatearLempiras(fila.vencido_centavos ?? 0)}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {formatearLempiras(fila.saldo_a_favor_centavos ?? 0)}
                  </td>
                  <td className="py-2">
                    <Insignia estado={fila.en_mora ? "en_mora" : "al_dia"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Tarjeta>
  );
}
