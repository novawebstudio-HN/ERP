"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { AccionConMotivo } from "@/componentes/cobros/AccionConMotivo";
import {
  INSIGNIA_CARGO,
  INSIGNIA_PAGO,
  TEXTO_ESTADO_CARGO,
  TEXTO_ESTADO_PAGO,
} from "@/componentes/cobros/estados";
import { Aviso } from "@/componentes/ui/Aviso";
import { EnlaceBoton } from "@/componentes/ui/Boton";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Insignia } from "@/componentes/ui/Insignia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { mensajeDeErrorCobro, NOMBRE_METODO } from "@/lib/cobros";
import {
  formatearFecha,
  formatearFechaHora,
  formatearLempiras,
  formatearPeriodo,
} from "@/lib/formato";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import type { Enumerado, Fila, FilaVista } from "@/lib/supabase/tipos";

type Saldo = FilaVista<"saldos_cargos">;

interface Pago {
  id: string;
  monto_centavos: number;
  metodo: Enumerado<"metodo_pago">;
  referencia: string | null;
  estado: Enumerado<"estado_pago">;
  enviado_en: string;
  motivo_rechazo: string | null;
  motivo_anulacion: string | null;
  recibos_oficina: { numero_recibo: number } | null;
}

interface Datos {
  cuenta: FilaVista<"estado_cuenta_casas">;
  saldos: Saldo[];
  pagos: Pago[];
  conceptos: Record<string, string>;
  motivosCargo: Record<string, string | null>;
}

/** Estado de cuenta de una casa (/admin/casa/?codigo=B-14), con sus anulaciones. */
export default function PaginaCasa() {
  return (
    <MarcoAdmin>
      <Suspense fallback={<Cargando />}>
        <DetalleCasa />
      </Suspense>
    </MarcoAdmin>
  );
}

function DetalleCasa() {
  const codigo = useSearchParams().get("codigo") ?? "";
  const [version, setVersion] = useState(0);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    const cliente = obtenerClienteSupabase();
    void (async () => {
      const cuenta = await cliente
        .from("estado_cuenta_casas")
        .select("*")
        .eq("codigo", codigo)
        .maybeSingle();
      if (cuenta.error || !cuenta.data?.casa_id) {
        setError(cuenta.error ? "No se pudo cargar la casa." : `No existe la casa ${codigo}.`);
        return;
      }
      const casaId = cuenta.data.casa_id;
      const [saldos, pagos, conceptos, cargos] = await Promise.all([
        cliente
          .from("saldos_cargos")
          .select("*")
          .eq("casa_id", casaId)
          .order("periodo", { ascending: false }),
        cliente
          .from("pagos")
          .select(
            "id, monto_centavos, metodo, referencia, estado, enviado_en, motivo_rechazo, motivo_anulacion, recibos_oficina(numero_recibo)",
          )
          .eq("casa_id", casaId)
          .order("enviado_en", { ascending: false })
          .returns<Pago[]>(),
        cliente.from("conceptos_cobro").select("id, nombre"),
        cliente.from("cargos").select("id, motivo_anulacion").eq("casa_id", casaId),
      ]);
      if (saldos.error || pagos.error || conceptos.error || cargos.error) {
        setError("No se pudo cargar el estado de cuenta.");
        return;
      }
      setError(null);
      setDatos({
        cuenta: cuenta.data,
        saldos: saldos.data,
        pagos: pagos.data,
        conceptos: Object.fromEntries(conceptos.data.map((c) => [c.id, c.nombre])),
        motivosCargo: Object.fromEntries(
          cargos.data.map((c: Pick<Fila<"cargos">, "id" | "motivo_anulacion">) => [
            c.id,
            c.motivo_anulacion,
          ]),
        ),
      });
    })();
  }, [codigo, version]);

  async function anularPago(pago: Pago, motivo: string) {
    const { error: e } = await obtenerClienteSupabase().rpc("anular_pago", {
      p_pago: pago.id,
      p_motivo: motivo,
    });
    if (e) return mensajeDeErrorCobro(e);
    setAviso(
      `Pago de ${formatearLempiras(pago.monto_centavos)} anulado. Los cargos se recalcularon.`,
    );
    setVersion((v) => v + 1);
    return null;
  }

  async function anularCargo(saldo: Saldo, motivo: string) {
    const { error: e } = await obtenerClienteSupabase().rpc("anular_cargo", {
      p_cargo: saldo.cargo_id!,
      p_motivo: motivo,
    });
    if (e) return mensajeDeErrorCobro(e);
    setAviso("Cargo anulado. Lo que se había pagado de él quedó como saldo a favor.");
    setVersion((v) => v + 1);
    return null;
  }

  if (error) {
    return (
      <>
        <EncabezadoPagina titulo={`Casa ${codigo}`} />
        <Aviso tipo="peligro" anunciar>
          {error}
        </Aviso>
        <EnlaceBoton href="/admin/" variante="secundario" className="self-start">
          Volver al panel
        </EnlaceBoton>
      </>
    );
  }
  if (!datos) return <Cargando />;

  const { cuenta } = datos;
  return (
    <>
      <EncabezadoPagina titulo={`Casa ${codigo}`} descripcion="Estado de cuenta e historial." />
      {aviso && (
        <Aviso tipo="exito" anunciar>
          {aviso}
        </Aviso>
      )}
      <Tarjeta>
        <div className="flex flex-col gap-3">
          <Insignia estado={cuenta.en_mora ? "en_mora" : "al_dia"} className="self-start" />
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Dato titulo="Por pagar" valor={cuenta.pendiente_centavos} />
            <Dato titulo="Vencido" valor={cuenta.vencido_centavos} />
            <Dato titulo="Saldo a favor" valor={cuenta.saldo_a_favor_centavos} />
          </dl>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Cargos" descripcion="Un cargo cobrado por error se anula con motivo.">
        {datos.saldos.length === 0 && <p className="text-texto-secundario">Sin cargos todavía.</p>}
        <ul className="divide-y divide-borde">
          {datos.saldos.map((s) => {
            const estado = s.estado ?? "pendiente";
            const nombre = datos.conceptos[s.concepto_id ?? ""] ?? "Cargo";
            return (
              <li key={s.cargo_id} className="flex flex-col gap-2 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {nombre} · {formatearPeriodo(s.periodo ?? "")}
                    </p>
                    <p className="text-sm text-texto-secundario">
                      {formatearLempiras(s.monto_centavos ?? 0)} · vence{" "}
                      {formatearFecha(s.fecha_vencimiento ?? "")}
                      {s.saldo_centavos ? ` · saldo ${formatearLempiras(s.saldo_centavos)}` : ""}
                      {estado === "anulado" && datos.motivosCargo[s.cargo_id ?? ""]
                        ? ` · ${datos.motivosCargo[s.cargo_id ?? ""]}`
                        : ""}
                    </p>
                  </div>
                  <Insignia
                    estado={s.vencido ? "vencido" : INSIGNIA_CARGO[estado]}
                    texto={s.vencido ? "Vencido" : TEXTO_ESTADO_CARGO[estado]}
                  />
                </div>
                {estado !== "anulado" && (
                  <AccionConMotivo
                    texto="Anular cargo"
                    etiquetaAccesible={`Anular el cargo de ${nombre} de ${formatearPeriodo(s.periodo ?? "")}`}
                    textoConfirmar="Confirmar anulación"
                    etiquetaMotivo="Motivo de la anulación"
                    variante="fantasma"
                    alConfirmar={(motivo) => anularCargo(s, motivo)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </Tarjeta>

      <Tarjeta
        titulo="Pagos"
        descripcion="Anular un pago aprobado revierte su aplicación a los cargos."
      >
        {datos.pagos.length === 0 && <p className="text-texto-secundario">Sin pagos todavía.</p>}
        <ul className="divide-y divide-borde">
          {datos.pagos.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">
                    {formatearLempiras(p.monto_centavos)} · {NOMBRE_METODO[p.metodo]}
                    {p.recibos_oficina
                      ? ` · recibo N.º ${String(p.recibos_oficina.numero_recibo).padStart(6, "0")}`
                      : ""}
                  </p>
                  <p className="text-sm text-texto-secundario">
                    {formatearFechaHora(p.enviado_en)}
                    {p.referencia ? ` · ${p.referencia}` : ""}
                    {p.motivo_rechazo ? ` · ${p.motivo_rechazo}` : ""}
                    {p.motivo_anulacion ? ` · ${p.motivo_anulacion}` : ""}
                  </p>
                </div>
                <Insignia estado={INSIGNIA_PAGO[p.estado]} texto={TEXTO_ESTADO_PAGO[p.estado]} />
              </div>
              {p.estado === "aprobado" && (
                <AccionConMotivo
                  texto="Anular pago"
                  etiquetaAccesible={`Anular el pago de ${formatearLempiras(p.monto_centavos)}`}
                  textoConfirmar="Confirmar anulación"
                  etiquetaMotivo="Motivo de la anulación"
                  variante="fantasma"
                  alConfirmar={(motivo) => anularPago(p, motivo)}
                />
              )}
            </li>
          ))}
        </ul>
      </Tarjeta>
    </>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: number | null }) {
  return (
    <div className="rounded-lg bg-fondo p-3">
      <dt className="text-sm text-texto-secundario">{titulo}</dt>
      <dd className="text-xl font-semibold">{formatearLempiras(valor ?? 0)}</dd>
    </div>
  );
}
