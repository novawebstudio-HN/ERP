"use client";

import Link from "next/link";
import { useState } from "react";
import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import {
  IndicadoresColonia,
  TablaEstadoCasas,
  useEstadoColonia,
} from "@/componentes/cobros/EstadoColonia";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { mensajeDeErrorCobro } from "@/lib/cobros";
import { formatearPeriodo } from "@/lib/formato";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

export default function PanelAdministracion() {
  const colonia = useEstadoColonia();
  return (
    <MarcoAdmin>
      <EncabezadoPagina titulo="Panel" descripcion="Cómo van los cobros de la colonia." />
      <IndicadoresColonia datos={colonia} />
      {!!colonia.porRevisar && (
        <Aviso tipo="alerta" titulo="Transferencias por revisar">
          Hay{" "}
          {colonia.porRevisar === 1 ? "1 transferencia" : `${colonia.porRevisar} transferencias`}{" "}
          esperando revisión.{" "}
          <Link href="/admin/transferencias/" className="font-semibold underline">
            Ir a la bandeja
          </Link>
        </Aviso>
      )}
      <GenerarCargos alGenerar={colonia.recargar} />
      <TablaEstadoCasas estados={colonia.estados} rutaDetalle="/admin/casa/" />
    </MarcoAdmin>
  );
}

/**
 * Los cargos del mes se generan solos el día 1 (tarea programada en la base de
 * datos). Este botón sirve si hace falta generarlos a mano, por ejemplo
 * después de agregar casas: no duplica nada.
 */
function GenerarCargos({ alGenerar }: { alGenerar: () => void }) {
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ tipo: "exito" | "peligro"; texto: string } | null>(
    null,
  );

  async function generar() {
    setEnviando(true);
    setResultado(null);
    const { data, error } = await obtenerClienteSupabase().rpc("generar_cargos_del_mes");
    setEnviando(false);
    if (error) {
      setResultado({ tipo: "peligro", texto: mensajeDeErrorCobro(error) });
      return;
    }
    setResultado({
      tipo: "exito",
      texto:
        data === 0
          ? "Los cargos de este mes ya estaban generados. No se duplicó nada."
          : `Se ${data === 1 ? "generó 1 cargo" : `generaron ${data} cargos`}.`,
    });
    alGenerar();
  }

  return (
    <Tarjeta
      titulo={`Cargos de ${formatearPeriodo(new Date())}`}
      descripcion="Se generan solos el día 1 de cada mes para las casas ocupadas. Si agregaste casas, puedes generarlos ahora."
    >
      <div className="flex flex-col gap-3">
        <Boton variante="secundario" className="self-start" disabled={enviando} onClick={generar}>
          {enviando ? "Generando…" : "Generar cargos del mes"}
        </Boton>
        {resultado && (
          <Aviso tipo={resultado.tipo} anunciar>
            {resultado.texto}
          </Aviso>
        )}
      </div>
    </Tarjeta>
  );
}
