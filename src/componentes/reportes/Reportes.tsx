"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo, CampoSeleccion } from "@/componentes/ui/Campo";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { inicioDelMes, NOMBRE_METODO } from "@/lib/cobros";
import { crearExcel, descargarArchivo, TIPO_EXCEL, type Hoja } from "@/lib/excel";
import { formatearFecha, formatearLempiras, formatearPeriodo } from "@/lib/formato";
import {
  diasDelMes,
  filasCuadre,
  hojaCuadre,
  hojaDescuentos,
  hojaMora,
  hojaPagos,
  hojaResumenPagos,
  mesesRecientes,
  nombreArchivo,
  rangoEnHonduras,
  reporteMora,
  resumirDescuentos,
  resumirPagos,
  type CuadreMes,
  type DescuentoParaReporte,
  type FilaMora,
  type PagoParaReporte,
} from "@/lib/reportes";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

function descargar(hojas: Hoja[], nombre: string) {
  descargarArchivo(crearExcel(hojas), nombre, TIPO_EXCEL);
}

function BotonExcel({ etiqueta, alDescargar }: { etiqueta: string; alDescargar: () => void }) {
  return (
    <Boton variante="secundario" aria-label={etiqueta} onClick={alDescargar}>
      Descargar Excel
    </Boton>
  );
}

function Cifra({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-borde p-3">
      <dt className="text-sm text-texto-secundario">{titulo}</dt>
      <dd className="text-xl font-semibold">{children}</dd>
    </div>
  );
}

/** Reportes para la administración y la Junta (solo lectura). */
export function Reportes() {
  const [{ desde, hasta }, setRango] = useState(() => diasDelMes(inicioDelMes()));
  const [error, setError] = useState<string | null>(null);

  function cambiar(campo: "desde" | "hasta", valor: string) {
    const nuevo = { desde, hasta, [campo]: valor };
    setError(
      nuevo.desde && nuevo.hasta && nuevo.desde > nuevo.hasta
        ? "La fecha inicial va antes de la final."
        : null,
    );
    setRango(nuevo);
  }

  return (
    <>
      <ReporteMora />
      <Tarjeta
        titulo="Rango de fechas"
        descripcion="Se usa para los reportes de pagos y de descuentos."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo
            etiqueta="Desde"
            type="date"
            value={desde}
            onChange={(e) => cambiar("desde", e.target.value)}
          />
          <Campo
            etiqueta="Hasta"
            type="date"
            value={hasta}
            onChange={(e) => cambiar("hasta", e.target.value)}
          />
        </div>
        {error && (
          <Aviso tipo="alerta" anunciar>
            {error}
          </Aviso>
        )}
      </Tarjeta>
      {!error && desde && hasta && (
        <>
          <ReportePagos desde={desde} hasta={hasta} />
          <ReporteDescuentos desde={desde} hasta={hasta} />
        </>
      )}
      <CuadreDelMes />
    </>
  );
}

function ReporteMora() {
  const [filas, setFilas] = useState<FilaMora[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const cliente = obtenerClienteSupabase();
    void Promise.all([
      cliente.from("estado_cuenta_casas").select("*"),
      cliente.from("saldos_cargos").select("casa_id, periodo, saldo_centavos").eq("vencido", true),
      cliente
        .from("residencias")
        .select("casa_id, perfiles(nombre_completo, telefono)")
        .eq("es_contacto_principal", true)
        .is("fecha_fin", null),
    ]).then(([estados, vencidos, contactos]) => {
      if (estados.error || vencidos.error || contactos.error) {
        setError(true);
        return;
      }
      setFilas(
        reporteMora(
          estados.data,
          vencidos.data,
          contactos.data.map((c) => ({
            casa_id: c.casa_id,
            nombre: c.perfiles?.nombre_completo ?? "",
            telefono: c.perfiles?.telefono ?? null,
          })),
        ),
      );
    });
  }, []);

  const total = filas?.reduce((t, f) => t + f.vencidoCentavos, 0) ?? 0;

  return (
    <Tarjeta
      titulo="Casas en mora"
      descripcion="Casas con algún cargo vencido sin pagar, de la deuda más grande a la más chica."
      acciones={
        filas &&
        filas.length > 0 && (
          <BotonExcel
            etiqueta="Descargar Excel de casas en mora"
            alDescargar={() => descargar([hojaMora(filas)], nombreArchivo("mora", inicioDelMes()))}
          />
        )
      }
    >
      {error ? (
        <Aviso tipo="peligro">No se pudo cargar el reporte de mora.</Aviso>
      ) : !filas ? (
        <Cargando />
      ) : filas.length === 0 ? (
        <p className="text-texto-secundario">Ninguna casa está en mora.</p>
      ) : (
        <div className="flex flex-col gap-3">
          <p>
            <strong>{filas.length}</strong> {filas.length === 1 ? "casa debe" : "casas deben"}{" "}
            <strong>{formatearLempiras(total)}</strong> vencidos.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" aria-label="Casas en mora">
              <thead>
                <tr className="border-b border-borde">
                  <th className="py-2 pr-3">Casa</th>
                  <th className="py-2 pr-3">Contacto</th>
                  <th className="py-2 pr-3">Meses</th>
                  <th className="py-2 pr-3">Desde</th>
                  <th className="py-2 text-right">Vencido</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.casaId} className="border-b border-borde">
                    <td className="py-2 pr-3 font-semibold">{f.codigo}</td>
                    <td className="py-2 pr-3">
                      {f.contacto || "—"}
                      {f.telefono ? ` · ${f.telefono}` : ""}
                    </td>
                    <td className="py-2 pr-3">{f.mesesVencidos}</td>
                    <td className="py-2 pr-3">{f.desde ? formatearPeriodo(f.desde) : "—"}</td>
                    <td className="py-2 text-right">{formatearLempiras(f.vencidoCentavos)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Tarjeta>
  );
}

interface FilaPago {
  id: string;
  monto_centavos: number;
  metodo: string;
  estado: string;
  referencia: string | null;
  enviado_en: string;
  revisado_en: string | null;
  verificado_banco_en: string | null;
  casas: { codigo: string } | null;
  recibos_oficina: { numero_recibo: number } | null;
}

function ReportePagos({ desde, hasta }: { desde: string; hasta: string }) {
  const [datos, setDatos] = useState<{ clave: string; pagos: PagoParaReporte[] } | null>(null);
  const [error, setError] = useState(false);
  const clave = `${desde}|${hasta}`;

  useEffect(() => {
    const { inicio, fin } = rangoEnHonduras(desde, hasta);
    void obtenerClienteSupabase()
      .from("pagos")
      .select(
        "id, monto_centavos, metodo, estado, referencia, enviado_en, revisado_en, verificado_banco_en, casas(codigo), recibos_oficina(numero_recibo)",
      )
      .gte("enviado_en", inicio)
      .lt("enviado_en", fin)
      .order("enviado_en")
      .limit(10000)
      .returns<FilaPago[]>()
      .then(({ data, error: e }) => {
        setError(!!e);
        setDatos({
          clave: `${desde}|${hasta}`,
          pagos: (data ?? []).map((p) => ({
            id: p.id,
            codigo_casa: p.casas?.codigo ?? "",
            monto_centavos: p.monto_centavos,
            metodo: p.metodo,
            estado: p.estado,
            referencia: p.referencia,
            enviado_en: p.enviado_en,
            revisado_en: p.revisado_en,
            verificado_banco_en: p.verificado_banco_en,
            numero_recibo: p.recibos_oficina?.numero_recibo ?? null,
          })),
        });
      });
  }, [desde, hasta]);

  const pagos = datos?.clave === clave ? datos.pagos : null;
  const resumen = pagos ? resumirPagos(pagos) : null;

  return (
    <Tarjeta
      titulo="Pagos recibidos"
      descripcion={`Del ${formatearFecha(desde)} al ${formatearFecha(hasta)}, por la fecha en que se reportaron.`}
      acciones={
        pagos &&
        resumen && (
          <BotonExcel
            etiqueta="Descargar Excel de pagos"
            alDescargar={() =>
              descargar(
                [hojaResumenPagos(resumen, desde, hasta), hojaPagos(pagos)],
                nombreArchivo("pagos", desde, hasta),
              )
            }
          />
        )
      }
    >
      {error ? (
        <Aviso tipo="peligro">No se pudieron cargar los pagos.</Aviso>
      ) : !resumen ? (
        <Cargando />
      ) : (
        <div className="flex flex-col gap-3">
          <dl className="grid gap-3 sm:grid-cols-3">
            <Cifra titulo="Aprobados">
              {resumen.cantidad} · {formatearLempiras(resumen.centavos)}
            </Cifra>
            <Cifra titulo="En revisión">{resumen.enRevision}</Cifra>
            <Cifra titulo="Rechazados o anulados">{resumen.rechazados + resumen.anulados}</Cifra>
          </dl>
          {resumen.porMetodo.length > 0 && (
            <ul className="divide-y divide-borde" aria-label="Pagos por método">
              {resumen.porMetodo.map((m) => (
                <li key={m.metodo} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>
                    {NOMBRE_METODO[m.metodo] ?? m.metodo}: {m.cantidad}
                    {m.metodo === "transferencia" && ` (${m.verificadas} verificadas con el banco)`}
                  </span>
                  <span className="font-semibold">{formatearLempiras(m.centavos)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Tarjeta>
  );
}

interface FilaDescuento {
  monto_centavos: number;
  creado_en: string;
  reglas_descuento: { nombre: string } | null;
  cargos: {
    periodo: string;
    casas: { codigo: string } | null;
    conceptos_cobro: { nombre: string } | null;
  } | null;
}

function ReporteDescuentos({ desde, hasta }: { desde: string; hasta: string }) {
  const [datos, setDatos] = useState<{ clave: string; filas: DescuentoParaReporte[] } | null>(null);
  const [error, setError] = useState(false);
  const clave = `${desde}|${hasta}`;

  useEffect(() => {
    const { inicio, fin } = rangoEnHonduras(desde, hasta);
    void obtenerClienteSupabase()
      .from("descuentos_aplicados")
      .select(
        "monto_centavos, creado_en, reglas_descuento(nombre), cargos(periodo, casas(codigo), conceptos_cobro(nombre))",
      )
      .gte("creado_en", inicio)
      .lt("creado_en", fin)
      .order("creado_en")
      .limit(10000)
      .returns<FilaDescuento[]>()
      .then(({ data, error: e }) => {
        setError(!!e);
        setDatos({
          clave: `${desde}|${hasta}`,
          filas: (data ?? []).map((d) => ({
            regla: d.reglas_descuento?.nombre ?? "",
            codigo_casa: d.cargos?.casas?.codigo ?? "",
            concepto: d.cargos?.conceptos_cobro?.nombre ?? "",
            periodo: d.cargos?.periodo ?? "",
            monto_centavos: d.monto_centavos,
            aplicado_en: d.creado_en,
          })),
        });
      });
  }, [desde, hasta]);

  const filas = datos?.clave === clave ? datos.filas : null;
  const totales = filas ? resumirDescuentos(filas) : null;

  return (
    <Tarjeta
      titulo="Descuentos aplicados"
      descripcion="Cuánto se dejó de cobrar por cada regla aprobada por la Junta."
      acciones={
        filas &&
        filas.length > 0 && (
          <BotonExcel
            etiqueta="Descargar Excel de descuentos"
            alDescargar={() =>
              descargar([hojaDescuentos(filas)], nombreArchivo("descuentos", desde, hasta))
            }
          />
        )
      }
    >
      {error ? (
        <Aviso tipo="peligro">No se pudieron cargar los descuentos.</Aviso>
      ) : !totales ? (
        <Cargando />
      ) : totales.length === 0 ? (
        <p className="text-texto-secundario">No se aplicaron descuentos en esas fechas.</p>
      ) : (
        <ul className="divide-y divide-borde" aria-label="Descuentos por regla">
          {totales.map((t) => (
            <li key={t.regla} className="flex flex-wrap justify-between gap-2 py-2">
              <span>
                {t.regla}: {t.cargos} {t.cargos === 1 ? "cargo" : "cargos"} en {t.casas}{" "}
                {t.casas === 1 ? "casa" : "casas"}
              </span>
              <span className="font-semibold">{formatearLempiras(t.centavos)}</span>
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}

/** Cuadre de un mes. La administración puede cerrarlo con `accion`. */
export function CuadreDelMes({
  accion,
  version = 0,
}: {
  accion?: (periodo: string, cerrado: boolean) => ReactNode;
  version?: number;
}) {
  const [meses] = useState(() => mesesRecientes(inicioDelMes(), 24));
  const [periodo, setPeriodo] = useState(() => meses[1] ?? meses[0] ?? inicioDelMes());
  const [datos, setDatos] = useState<{
    clave: string;
    cuadre: CuadreMes;
    cerrado: string | null;
  } | null>(null);
  const [error, setError] = useState(false);
  const clave = `${periodo}|${version}`;

  useEffect(() => {
    const cliente = obtenerClienteSupabase();
    void Promise.all([
      cliente.rpc("resumen_del_mes", { p_periodo: periodo }),
      cliente.from("cierres_mes").select("cerrado_en").eq("periodo", periodo).maybeSingle(),
    ]).then(([resumen, cierre]) => {
      if (resumen.error || cierre.error) {
        setError(true);
        return;
      }
      setError(false);
      setDatos({
        clave: `${periodo}|${version}`,
        cuadre: resumen.data as unknown as CuadreMes,
        cerrado: cierre.data?.cerrado_en ?? null,
      });
    });
  }, [periodo, version]);

  const actual = datos?.clave === clave ? datos : null;

  return (
    <Tarjeta
      titulo="Cuadre del mes"
      descripcion="Lo cargado, lo cobrado y lo recibido en un mes."
      acciones={
        actual && (
          <BotonExcel
            etiqueta="Descargar Excel del cuadre"
            alDescargar={() =>
              descargar(
                [hojaCuadre(actual.cuadre, !!actual.cerrado)],
                nombreArchivo("cuadre", periodo.slice(0, 7)),
              )
            }
          />
        )
      }
    >
      <div className="flex flex-col gap-4">
        <CampoSeleccion etiqueta="Mes" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
          {meses.map((m) => (
            <option key={m} value={m}>
              {formatearPeriodo(m)}
            </option>
          ))}
        </CampoSeleccion>
        {error ? (
          <Aviso tipo="peligro">No se pudo cargar el cuadre.</Aviso>
        ) : !actual ? (
          <Cargando />
        ) : (
          <>
            {actual.cerrado ? (
              <Aviso tipo="exito">
                Mes cerrado el {formatearFecha(actual.cerrado)}. Sus cifras ya no cambian.
              </Aviso>
            ) : (
              <Aviso tipo="info">Mes abierto: las cifras pueden cambiar.</Aviso>
            )}
            <table className="w-full text-left text-sm" aria-label="Cuadre del mes">
              <tbody>
                {filasCuadre(actual.cuadre).map((f) => (
                  <tr key={f.concepto} className="border-b border-borde">
                    <th scope="row" className="py-2 pr-3 font-normal">
                      {f.concepto}
                    </th>
                    <td className="py-2 text-right font-semibold">
                      {f.monto ? formatearLempiras(f.valor) : f.valor}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {accion?.(periodo, !!actual.cerrado)}
          </>
        )}
      </div>
    </Tarjeta>
  );
}
