"use client";

import { useSyncExternalStore } from "react";
import { CodigoQR } from "@/componentes/garita/CodigoQR";
import { Aviso } from "@/componentes/ui/Aviso";
import { Logo } from "@/componentes/ui/Logo";
import { formatearFechaHora } from "@/lib/formato";
import { leerPaseSinVerificar } from "@/lib/garita/pase";
import { useAhora } from "@/lib/usar-ahora";

function suscribirse(avisar: () => void) {
  window.addEventListener("hashchange", avisar);
  return () => window.removeEventListener("hashchange", avisar);
}

/**
 * Página pública que abre la visita desde WhatsApp: muestra el QR del pase.
 * El token viaja después del "#", así que nunca llega a ningún servidor. No
 * necesita cuenta: la garita verifica la firma del QR.
 */
export default function PaginaPase() {
  const token = useSyncExternalStore(
    suscribirse,
    () => decodeURIComponent(window.location.hash.slice(1)),
    () => "",
  );
  const pase = token ? leerPaseSinVerificar(token) : null;
  const ahora = useAhora();
  const vencido = pase ? pase.validoHasta.getTime() < ahora : false;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 py-8">
      <Logo />
      {!pase ? (
        <Aviso tipo="alerta" titulo="Este enlace no tiene un pase válido">
          Pide a la persona que te invitó que te lo vuelva a enviar.
        </Aviso>
      ) : (
        <>
          <div>
            <h1 className="font-titulo text-2xl font-semibold">
              {pase.tipo === "visita"
                ? `Pase de visita${pase.nombreVisita ? `: ${pase.nombreVisita}` : ""}`
                : "Pase de residente"}
            </h1>
            <p className="text-texto-secundario">Casa {pase.codigoCasa}</p>
          </div>
          {vencido && (
            <Aviso tipo="alerta" anunciar>
              Este pase ya venció. Pide uno nuevo.
            </Aviso>
          )}
          <CodigoQR texto={token} etiqueta={`Código QR del pase para la casa ${pase.codigoCasa}`} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="font-semibold">Desde</dt>
            <dd>{formatearFechaHora(pase.validoDesde)}</dd>
            <dt className="font-semibold">Hasta</dt>
            <dd>{formatearFechaHora(pase.validoHasta)}</dd>
            {pase.placa && (
              <>
                <dt className="font-semibold">Placa</dt>
                <dd>{pase.placa}</dd>
              </>
            )}
          </dl>
          <p className="text-texto-secundario">
            Muestra este código en la garita.{" "}
            {pase.usoUnico ? "Sirve para entrar una sola vez." : ""} Sube el brillo de la pantalla
            para que se lea mejor.
          </p>
        </>
      )}
    </main>
  );
}
