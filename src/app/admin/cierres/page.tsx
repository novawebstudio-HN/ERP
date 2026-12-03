"use client";

import { useEffect, useState } from "react";
import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { CuadreDelMes } from "@/componentes/reportes/Reportes";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { inicioDelMes, mensajeDeErrorCobro } from "@/lib/cobros";
import { formatearFechaHora, formatearPeriodo } from "@/lib/formato";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

interface Cierre {
  id: string;
  periodo: string;
  cerrado_en: string;
  perfiles: { nombre_completo: string } | null;
}

/** Cerrar un mes: sus cifras quedan congeladas y el cuadre guardado. */
export default function CierreDeMes() {
  const [version, setVersion] = useState(0);
  const [aviso, setAviso] = useState<{ tipo: "exito" | "peligro"; texto: string } | null>(null);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [cierres, setCierres] = useState<Cierre[] | null>(null);
  const [mesActual] = useState(() => inicioDelMes());

  useEffect(() => {
    void obtenerClienteSupabase()
      .from("cierres_mes")
      .select("id, periodo, cerrado_en, perfiles(nombre_completo)")
      .order("periodo", { ascending: false })
      .returns<Cierre[]>()
      .then(({ data }) => setCierres(data ?? []));
  }, [version]);

  async function cerrar(periodo: string) {
    setEnviando(true);
    const { error } = await obtenerClienteSupabase().rpc("cerrar_mes", { p_periodo: periodo });
    setEnviando(false);
    setConfirmando(null);
    if (error) {
      setAviso({ tipo: "peligro", texto: mensajeDeErrorCobro(error) });
      return;
    }
    setAviso({ tipo: "exito", texto: `Se cerró el mes de ${formatearPeriodo(periodo)}.` });
    setVersion((v) => v + 1);
  }

  return (
    <MarcoAdmin>
      <EncabezadoPagina
        titulo="Cierre de mes"
        descripcion="Revisa el cuadre y cierra el mes cuando esté conciliado. Un mes cerrado ya no acepta cargos nuevos, cambios de montos ni anulaciones."
      />
      {aviso && (
        <Aviso tipo={aviso.tipo} anunciar>
          {aviso.texto}
        </Aviso>
      )}
      <CuadreDelMes
        version={version}
        accion={(periodo, cerrado) =>
          cerrado ? null : periodo >= mesActual ? (
            <p className="text-sm text-texto-secundario">
              Este mes todavía no termina; se podrá cerrar a partir del día 1 del mes siguiente.
            </p>
          ) : confirmando === periodo ? (
            <div className="flex flex-col gap-3 rounded-lg border border-borde p-3">
              <p>
                ¿Cerrar {formatearPeriodo(periodo)}? Después no se podrá cambiar; cualquier
                corrección se hará como ajuste en un mes abierto.
              </p>
              <div className="flex flex-wrap gap-2">
                <Boton disabled={enviando} onClick={() => void cerrar(periodo)}>
                  {enviando ? "Cerrando…" : "Sí, cerrar el mes"}
                </Boton>
                <Boton variante="secundario" onClick={() => setConfirmando(null)}>
                  Cancelar
                </Boton>
              </div>
            </div>
          ) : (
            <Boton className="self-start" onClick={() => setConfirmando(periodo)}>
              Cerrar {formatearPeriodo(periodo)}
            </Boton>
          )
        }
      />
      <Tarjeta titulo="Meses cerrados">
        {!cierres ? null : cierres.length === 0 ? (
          <p className="text-texto-secundario">Todavía no se ha cerrado ningún mes.</p>
        ) : (
          <ul className="divide-y divide-borde" aria-label="Meses cerrados">
            {cierres.map((c) => (
              <li key={c.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="font-semibold">{formatearPeriodo(c.periodo)}</span>
                <span className="text-sm text-texto-secundario">
                  {formatearFechaHora(c.cerrado_en)}
                  {c.perfiles?.nombre_completo ? ` · ${c.perfiles.nombre_completo}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
    </MarcoAdmin>
  );
}
