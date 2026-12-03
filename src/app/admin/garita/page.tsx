"use client";

import { useCallback, useEffect, useState } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { AccionConMotivo } from "@/componentes/cobros/AccionConMotivo";
import { Aviso } from "@/componentes/ui/Aviso";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { mensajeDeErrorCobro } from "@/lib/cobros";
import { formatearFechaHora } from "@/lib/formato";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

interface Evento {
  id: string;
  direccion: "entrada" | "salida";
  ocurrido_en: string;
  sincronizado_en: string;
  sin_conexion: boolean;
  requiere_revision: boolean;
  motivo_revision: string | null;
  nota: string | null;
  nota_revision: string | null;
  revisado_en: string | null;
  casas: { codigo: string } | null;
  guardia: { nombre_completo: string } | null;
  pases_acceso: { tipo: string; nombre_visita: string | null; uso_unico: boolean } | null;
}

const COLUMNAS =
  "id, direccion, ocurrido_en, sincronizado_en, sin_conexion, requiere_revision, motivo_revision, nota, nota_revision, revisado_en, casas(codigo), guardia:perfiles!eventos_acceso_guardia_id_fkey(nombre_completo), pases_acceso(tipo, nombre_visita, uso_unico)";

function describir(evento: Evento): string {
  const pase = evento.pases_acceso;
  if (!pase) return evento.nota ?? "Sin pase";
  return pase.tipo === "residente" ? "Pase de residente" : `Visita: ${pase.nombre_visita ?? ""}`;
}

/** Movimientos de la garita y los que el servidor marcó para revisión. */
export default function GaritaAdmin() {
  const [porRevisar, setPorRevisar] = useState<Evento[] | null>(null);
  const [recientes, setRecientes] = useState<Evento[] | null>(null);
  const [error, setError] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const cliente = obtenerClienteSupabase();
    void Promise.all([
      cliente
        .from("eventos_acceso")
        .select(COLUMNAS)
        .eq("requiere_revision", true)
        .order("ocurrido_en", { ascending: false }),
      cliente
        .from("eventos_acceso")
        .select(COLUMNAS)
        .order("ocurrido_en", { ascending: false })
        .limit(50),
    ]).then(([revision, ultimos]) => {
      if (revision.error || ultimos.error) {
        setError(true);
        return;
      }
      setPorRevisar(revision.data as unknown as Evento[]);
      setRecientes(ultimos.data as unknown as Evento[]);
    });
  }, [version]);

  const marcarRevisado = useCallback(async (evento: Evento, nota: string) => {
    const { error: e } = await obtenerClienteSupabase().rpc("marcar_evento_revisado", {
      p_evento: evento.id,
      p_nota: nota,
    });
    if (e) return mensajeDeErrorCobro(e);
    setAviso(`Revisión de la casa ${evento.casas?.codigo ?? ""} cerrada.`);
    setVersion((v) => v + 1);
    return null;
  }, []);

  return (
    <MarcoAdmin>
      <EncabezadoPagina
        titulo="Garita"
        descripcion="Entradas y salidas. El sistema marca para revisión los usos repetidos de pases de un solo uso y los pases revocados o vencidos."
      />
      {aviso && (
        <Aviso tipo="exito" anunciar>
          {aviso}
        </Aviso>
      )}
      {error && <Aviso tipo="peligro">No se pudieron cargar los movimientos.</Aviso>}
      {!error && (!porRevisar || !recientes) && <Cargando />}

      {porRevisar && (
        <Tarjeta titulo="Por revisar">
          {porRevisar.length === 0 ? (
            <p className="text-texto-secundario">No hay movimientos por revisar.</p>
          ) : (
            <ul className="flex flex-col gap-3" aria-label="Movimientos por revisar">
              {porRevisar.map((evento) => (
                <li
                  key={evento.id}
                  className="flex flex-col gap-2 rounded-lg border border-alerta-texto/30 bg-alerta-fondo p-3 text-alerta-texto"
                >
                  <p className="font-semibold">
                    Casa {evento.casas?.codigo} ·{" "}
                    {evento.direccion === "entrada" ? "Entrada" : "Salida"} · {describir(evento)}
                  </p>
                  <p>{evento.motivo_revision}</p>
                  <p className="text-sm">
                    {formatearFechaHora(evento.ocurrido_en)} · {evento.guardia?.nombre_completo}
                    {evento.sin_conexion ? " · registrado sin conexión" : ""}
                  </p>
                  <AccionConMotivo
                    texto="Marcar revisado"
                    etiquetaAccesible={`Marcar revisado el movimiento de la casa ${evento.casas?.codigo ?? ""}`}
                    textoConfirmar="Guardar revisión"
                    etiquetaMotivo="Qué se encontró"
                    ayuda="Queda en la bitácora con tu nombre."
                    alConfirmar={(nota) => marcarRevisado(evento, nota)}
                  />
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      )}

      {recientes && (
        <Tarjeta titulo="Movimientos recientes">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-texto-secundario">
                <tr>
                  <th className="py-2 pr-3 font-medium">Fecha</th>
                  <th className="py-2 pr-3 font-medium">Casa</th>
                  <th className="py-2 pr-3 font-medium">Movimiento</th>
                  <th className="py-2 pr-3 font-medium">Detalle</th>
                  <th className="py-2 font-medium">Guardia</th>
                </tr>
              </thead>
              <tbody>
                {recientes.map((evento) => (
                  <tr key={evento.id} className="border-t border-borde">
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {formatearFechaHora(evento.ocurrido_en)}
                    </td>
                    <td className="py-2 pr-3">{evento.casas?.codigo}</td>
                    <td className="py-2 pr-3">
                      {evento.direccion === "entrada" ? "Entrada" : "Salida"}
                      {evento.sin_conexion ? " (sin conexión)" : ""}
                    </td>
                    <td className="py-2 pr-3">
                      {describir(evento)}
                      {evento.nota_revision ? ` · Revisado: ${evento.nota_revision}` : ""}
                    </td>
                    <td className="py-2">{evento.guardia?.nombre_completo}</td>
                  </tr>
                ))}
                {recientes.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-3 text-texto-secundario">
                      Todavía no hay movimientos.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      )}
    </MarcoAdmin>
  );
}
