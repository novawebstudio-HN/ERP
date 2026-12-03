"use client";

import { useEffect, useState } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { AccionConMotivo } from "@/componentes/cobros/AccionConMotivo";
import { INSIGNIA_PAGO, TEXTO_ESTADO_PAGO } from "@/componentes/cobros/estados";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Insignia } from "@/componentes/ui/Insignia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { mensajeDeErrorCobro } from "@/lib/cobros";
import { formatearFechaHora, formatearLempiras } from "@/lib/formato";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import type { Enumerado } from "@/lib/supabase/tipos";

interface Transferencia {
  id: string;
  monto_centavos: number;
  referencia: string | null;
  referencia_banco: string | null;
  verificado_banco_en: string | null;
  ruta_comprobante: string | null;
  estado: Enumerado<"estado_pago">;
  enviado_en: string;
  revisado_en: string | null;
  motivo_rechazo: string | null;
  casas: { codigo: string } | null;
  perfiles: { nombre_completo: string } | null;
}

const COLUMNAS =
  "id, monto_centavos, referencia, referencia_banco, verificado_banco_en, ruta_comprobante, estado, enviado_en, revisado_en, motivo_rechazo, casas(codigo), perfiles!pagos_enviado_por_fkey(nombre_completo)";

/** Los comprobantes se ven con enlaces firmados que vencen en 10 minutos. */
const DURACION_ENLACE_SEGUNDOS = 600;

export default function BandejaTransferencias() {
  const [version, setVersion] = useState(0);
  const [pendientes, setPendientes] = useState<Transferencia[] | null>(null);
  const [revisadas, setRevisadas] = useState<Transferencia[] | null>(null);
  const [enlaces, setEnlaces] = useState<Record<string, string>>({});
  const [error, setError] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "exito" | "peligro"; texto: string } | null>(null);

  useEffect(() => {
    const cliente = obtenerClienteSupabase();
    void Promise.all([
      cliente
        .from("pagos")
        .select(COLUMNAS)
        .eq("metodo", "transferencia")
        .eq("estado", "en_revision")
        .order("enviado_en")
        .returns<Transferencia[]>(),
      cliente
        .from("pagos")
        .select(COLUMNAS)
        .eq("metodo", "transferencia")
        .neq("estado", "en_revision")
        .order("revisado_en", { ascending: false, nullsFirst: false })
        .limit(15)
        .returns<Transferencia[]>(),
    ]).then(async ([porRevisar, recientes]) => {
      if (porRevisar.error || recientes.error) {
        setError(true);
        return;
      }
      setPendientes(porRevisar.data);
      setRevisadas(recientes.data);
      const rutas = porRevisar.data.flatMap((p) =>
        p.ruta_comprobante ? [p.ruta_comprobante] : [],
      );
      if (rutas.length === 0) return;
      const { data } = await cliente.storage
        .from("comprobantes")
        .createSignedUrls(rutas, DURACION_ENLACE_SEGUNDOS);
      setEnlaces(
        Object.fromEntries(
          (data ?? []).flatMap((e) => (e.path && e.signedUrl ? [[e.path, e.signedUrl]] : [])),
        ),
      );
    });
  }, [version]);

  async function aprobar(pago: Transferencia) {
    setAviso(null);
    const { error: errorBase } = await obtenerClienteSupabase().rpc("aprobar_pago", {
      p_pago: pago.id,
    });
    if (errorBase) {
      setAviso({ tipo: "peligro", texto: mensajeDeErrorCobro(errorBase) });
      return;
    }
    setAviso({
      tipo: "exito",
      texto: `Pago de ${pago.casas?.codigo ?? "la casa"} aprobado y aplicado a sus cargos más antiguos.`,
    });
    setVersion((v) => v + 1);
  }

  async function rechazar(pago: Transferencia, motivo: string) {
    const { error: errorBase } = await obtenerClienteSupabase().rpc("rechazar_pago", {
      p_pago: pago.id,
      p_motivo: motivo,
    });
    if (errorBase) return mensajeDeErrorCobro(errorBase);
    setAviso({ tipo: "exito", texto: `Pago de ${pago.casas?.codigo ?? "la casa"} rechazado.` });
    setVersion((v) => v + 1);
    return null;
  }

  return (
    <MarcoAdmin>
      <EncabezadoPagina
        titulo="Transferencias por revisar"
        descripcion="Revisa cada comprobante y apruébalo o recházalo con motivo."
      />
      <Aviso tipo="info">
        Aprobar significa que el comprobante se ve correcto. Queda <strong>verificado</strong>{" "}
        cuando el extracto del banco lo respalda (conciliación).
      </Aviso>
      {error && (
        <Aviso tipo="peligro" anunciar>
          No se pudieron cargar las transferencias. Revisa tu conexión e intenta de nuevo.
        </Aviso>
      )}
      {aviso && (
        <Aviso tipo={aviso.tipo} anunciar>
          {aviso.texto}
        </Aviso>
      )}
      {!pendientes && !error && <Cargando />}
      {pendientes?.length === 0 && (
        <Tarjeta>
          <p className="text-texto-secundario">No hay transferencias pendientes. ¡Todo al día!</p>
        </Tarjeta>
      )}
      <ul className="flex flex-col gap-4" aria-label="Transferencias pendientes">
        {pendientes?.map((pago) => {
          const enlace = pago.ruta_comprobante ? enlaces[pago.ruta_comprobante] : undefined;
          const esPdf = pago.ruta_comprobante?.toLowerCase().endsWith(".pdf");
          return (
            <li key={pago.id}>
              <Tarjeta
                titulo={`Casa ${pago.casas?.codigo ?? "?"} · ${formatearLempiras(pago.monto_centavos)}`}
                descripcion={`Enviado ${formatearFechaHora(pago.enviado_en)}${
                  pago.perfiles?.nombre_completo ? ` por ${pago.perfiles.nombre_completo}` : ""
                }`}
              >
                <div className="flex flex-col gap-4 md:flex-row">
                  <div className="md:w-56 md:shrink-0">
                    {!pago.ruta_comprobante && (
                      <p className="text-sm text-texto-secundario">Sin comprobante adjunto.</p>
                    )}
                    {pago.ruta_comprobante && !enlace && <Cargando texto="Cargando comprobante…" />}
                    {enlace && !esPdf && (
                      <a href={enlace} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element -- URL firmada temporal */}
                        <img
                          src={enlace}
                          alt={`Comprobante de la casa ${pago.casas?.codigo ?? ""}`}
                          className="max-h-72 w-full rounded-lg border border-borde object-contain"
                        />
                      </a>
                    )}
                    {enlace && (
                      <a
                        href={enlace}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex min-h-11 items-center font-semibold text-primario underline"
                      >
                        Abrir comprobante{esPdf ? " (PDF)" : ""}
                      </a>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col gap-3">
                    <dl className="grid grid-cols-2 gap-2 text-sm">
                      <dt className="text-texto-secundario">Referencia</dt>
                      <dd className="font-medium">{pago.referencia || "—"}</dd>
                      <dt className="text-texto-secundario">Referencia del banco</dt>
                      <dd className="font-medium">{pago.referencia_banco || "—"}</dd>
                      <dt className="text-texto-secundario">Monto</dt>
                      <dd className="font-medium">{formatearLempiras(pago.monto_centavos)}</dd>
                    </dl>
                    <div className="flex flex-wrap gap-2">
                      <Boton
                        onClick={() => void aprobar(pago)}
                        aria-label={`Aprobar el pago de la casa ${pago.casas?.codigo ?? ""}`}
                      >
                        Aprobar
                      </Boton>
                      <AccionConMotivo
                        texto="Rechazar"
                        etiquetaAccesible={`Rechazar el pago de la casa ${pago.casas?.codigo ?? ""}`}
                        textoConfirmar="Confirmar rechazo"
                        etiquetaMotivo="Motivo del rechazo"
                        ayuda="La persona lo verá en su historial. Ej.: el comprobante no se lee."
                        alConfirmar={(motivo) => rechazar(pago, motivo)}
                      />
                    </div>
                  </div>
                </div>
              </Tarjeta>
            </li>
          );
        })}
      </ul>

      {revisadas && revisadas.length > 0 && (
        <Tarjeta titulo="Revisadas recientemente">
          <ul className="divide-y divide-borde">
            {revisadas.map((pago) => (
              <li key={pago.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-semibold">
                    {pago.casas?.codigo} · {formatearLempiras(pago.monto_centavos)}
                  </p>
                  <p className="text-sm text-texto-secundario">
                    {pago.referencia || "Sin referencia"}
                    {pago.revisado_en ? ` · ${formatearFechaHora(pago.revisado_en)}` : ""}
                    {pago.motivo_rechazo ? ` · ${pago.motivo_rechazo}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Insignia
                    estado={INSIGNIA_PAGO[pago.estado]}
                    texto={TEXTO_ESTADO_PAGO[pago.estado]}
                  />
                  {pago.estado === "aprobado" && (
                    <Insignia
                      estado={pago.verificado_banco_en ? "valido" : "pendiente"}
                      texto={
                        pago.verificado_banco_en
                          ? "Verificado con el banco"
                          : "Sin respaldo del banco"
                      }
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}
    </MarcoAdmin>
  );
}
