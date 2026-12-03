"use client";

import { useState, type FormEvent } from "react";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { CampoAreaTexto } from "@/componentes/ui/Campo";
import { Icono } from "@/componentes/ui/Icono";
import { Insignia } from "@/componentes/ui/Insignia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { transferenciasPorRevisarDemo, type TransferenciaPorRevisarDemo } from "@/datos-demo";
import { formatearFechaHora, formatearLempiras } from "@/lib/formato";

interface Revisada {
  transferencia: TransferenciaPorRevisarDemo;
  decision: "aprobado" | "rechazado";
  motivo?: string;
}

function TarjetaTransferencia({
  transferencia,
  alDecidir,
}: {
  transferencia: TransferenciaPorRevisarDemo;
  alDecidir: (revisada: Revisada) => void;
}) {
  const [rechazando, setRechazando] = useState(false);

  function confirmarRechazo(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const motivo = String(new FormData(evento.currentTarget).get("motivo") ?? "").trim();
    alDecidir({ transferencia, decision: "rechazado", motivo });
  }

  return (
    <li className="flex flex-col gap-4 rounded-xl border border-borde bg-superficie p-4 md:flex-row">
      <div
        role="img"
        aria-label={`Foto del comprobante de la casa ${transferencia.casa} (muestra)`}
        className="flex h-24 shrink-0 flex-col items-center justify-center gap-2 rounded-lg bg-fondo text-texto-secundario md:h-40 md:w-36"
      >
        <Icono nombre="pagos" className="size-8" />
        <span className="text-sm">Comprobante</span>
      </div>

      <div className="flex flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-titulo text-xl font-semibold">Casa {transferencia.casa}</p>
            <p className="text-sm text-texto-secundario">
              {transferencia.enviadaPor} · {formatearFechaHora(transferencia.fecha)}
            </p>
          </div>
          <p className="text-2xl font-semibold">{formatearLempiras(transferencia.montoCentavos)}</p>
        </div>

        <p>
          Referencia: <span className="font-mono font-semibold">{transferencia.referencia}</span>
        </p>

        {transferencia.coincidenciaBanco === "encontrada" ? (
          <Insignia
            estado="aprobado"
            texto="Coincide con un movimiento del BAC (sugerencia)"
            multilinea
            className="self-start"
          />
        ) : (
          <Insignia
            estado="pendiente"
            texto="Todavía no aparece en el extracto del BAC"
            multilinea
            className="self-start"
          />
        )}
        <p className="text-sm text-texto-secundario">
          Aprobar significa «recibido». El pago queda <strong>verificado</strong> solo cuando se
          confirma con el extracto del banco.
        </p>

        {rechazando ? (
          <form onSubmit={confirmarRechazo} className="flex flex-col gap-3">
            <CampoAreaTexto
              etiqueta="Motivo del rechazo"
              name="motivo"
              required
              ayuda="El residente verá este motivo."
              autoFocus
            />
            <div className="flex flex-wrap gap-2">
              <Boton type="submit" variante="peligro">
                Confirmar rechazo
              </Boton>
              <Boton variante="secundario" onClick={() => setRechazando(false)}>
                Cancelar
              </Boton>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Boton onClick={() => alDecidir({ transferencia, decision: "aprobado" })}>
              Aprobar
            </Boton>
            <Boton variante="secundario" onClick={() => setRechazando(true)}>
              Rechazar
            </Boton>
          </div>
        )}
      </div>
    </li>
  );
}

export function BandejaTransferencias() {
  const [pendientes, setPendientes] = useState(transferenciasPorRevisarDemo);
  const [revisadas, setRevisadas] = useState<Revisada[]>([]);
  const [ultima, setUltima] = useState<Revisada | null>(null);

  function decidir(revisada: Revisada) {
    setPendientes((actuales) => actuales.filter((t) => t.id !== revisada.transferencia.id));
    setRevisadas((actuales) => [revisada, ...actuales]);
    setUltima(revisada);
  }

  return (
    <>
      {ultima && (
        <Aviso tipo={ultima.decision === "aprobado" ? "exito" : "alerta"} anunciar>
          Transferencia de la casa {ultima.transferencia.casa}{" "}
          {ultima.decision === "aprobado" ? "aprobada" : "rechazada"} (demostración, no se guardó).
        </Aviso>
      )}

      <section aria-labelledby="titulo-pendientes" className="flex flex-col gap-3">
        <h2 id="titulo-pendientes" className="text-lg font-semibold">
          Por revisar ({pendientes.length})
        </h2>
        {pendientes.length === 0 ? (
          <Aviso tipo="exito">No hay transferencias pendientes.</Aviso>
        ) : (
          <ul className="flex flex-col gap-3">
            {pendientes.map((transferencia) => (
              <TarjetaTransferencia
                key={transferencia.id}
                transferencia={transferencia}
                alDecidir={decidir}
              />
            ))}
          </ul>
        )}
      </section>

      {revisadas.length > 0 && (
        <Tarjeta titulo="Revisadas en esta sesión">
          <ul className="divide-y divide-borde">
            {revisadas.map(({ transferencia, decision, motivo }) => (
              <li
                key={transferencia.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div>
                  <p className="font-semibold">
                    Casa {transferencia.casa} · {formatearLempiras(transferencia.montoCentavos)}
                  </p>
                  {motivo && <p className="text-sm text-texto-secundario">Motivo: {motivo}</p>}
                </div>
                <Insignia estado={decision} />
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}
    </>
  );
}
