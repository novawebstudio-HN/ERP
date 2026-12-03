"use client";

import { useEffect, useState } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { AccionConMotivo } from "@/componentes/cobros/AccionConMotivo";
import { TarjetaRegla, useReglas, type Regla } from "@/componentes/descuentos/Reglas";
import { MarcoJunta } from "@/componentes/junta/MarcoJunta";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { useAcceso } from "@/lib/acceso/sesion";
import { mensajeDeErrorCobro } from "@/lib/cobros";
import { NOMBRE_CARGO, type CargoJunta } from "@/lib/descuentos";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

export default function DescuentosJunta() {
  return (
    <MarcoJunta>
      <EncabezadoPagina
        titulo="Descuentos por firmar"
        descripcion="Cada regla se activa solo con las tres aprobaciones. Un rechazo la detiene."
      />
      <VistaFirmas />
    </MarcoJunta>
  );
}

function VistaFirmas() {
  const acceso = useAcceso();
  const [version, setVersion] = useState(0);
  const { reglas, error } = useReglas(version);
  const [cargo, setCargo] = useState<CargoJunta | null | undefined>(undefined);
  const [aviso, setAviso] = useState<{ tipo: "exito" | "peligro"; texto: string } | null>(null);

  useEffect(() => {
    void obtenerClienteSupabase()
      .from("roles_usuario")
      .select("cargo_junta")
      .eq("perfil_id", acceso.usuarioId)
      .eq("rol", "junta")
      .eq("activo", true)
      .maybeSingle()
      .then(({ data }) => setCargo((data?.cargo_junta as CargoJunta | null) ?? null));
  }, [acceso.usuarioId]);

  async function firmar(regla: Regla, decision: "aprobar" | "rechazar", comentario?: string) {
    if (!cargo) return "Tu usuario no tiene un cargo de la Junta asignado.";
    setAviso(null);
    const { error: e } = await obtenerClienteSupabase()
      .from("firmas_descuento")
      .insert({
        regla_id: regla.id,
        cargo_junta: cargo,
        perfil_id: acceso.usuarioId,
        decision,
        comentario: comentario ?? null,
      });
    if (e) {
      const texto = e.code === "23505" ? "Ya firmaste esta regla." : mensajeDeErrorCobro(e);
      if (decision === "aprobar") setAviso({ tipo: "peligro", texto });
      return texto;
    }
    setAviso({
      tipo: "exito",
      texto:
        decision === "aprobar"
          ? `Aprobaste «${regla.nombre}».`
          : `Rechazaste «${regla.nombre}». La regla quedó rechazada.`,
    });
    setVersion((v) => v + 1);
    return null;
  }

  if (!reglas || cargo === undefined) return error ? null : <Cargando />;

  const pendientes = reglas.filter((r) => r.estado === "firmas_pendientes");
  const otras = reglas.filter((r) => r.estado !== "firmas_pendientes" && r.estado !== "borrador");

  return (
    <>
      {cargo ? (
        <Aviso tipo="info">Firmas como {NOMBRE_CARGO[cargo]}.</Aviso>
      ) : (
        <Aviso tipo="alerta">
          Tu usuario no tiene un cargo de la Junta asignado. Pide a la administración que lo
          configure.
        </Aviso>
      )}
      {error && <Aviso tipo="peligro">No se pudieron cargar las reglas.</Aviso>}
      {aviso && (
        <Aviso tipo={aviso.tipo} anunciar>
          {aviso.texto}
        </Aviso>
      )}
      {pendientes.length === 0 && (
        <p className="text-texto-secundario">No hay reglas esperando tu firma.</p>
      )}
      <ul className="flex flex-col gap-4" aria-label="Reglas por firmar">
        {pendientes.map((regla) => {
          const yaFirmo = regla.firmas_descuento.some((f) => f.cargo_junta === cargo);
          return (
            <li key={regla.id}>
              <TarjetaRegla regla={regla}>
                {cargo && !yaFirmo && (
                  <div className="flex flex-wrap items-start gap-2">
                    <Boton
                      onClick={() => void firmar(regla, "aprobar")}
                      aria-label={`Aprobar «${regla.nombre}»`}
                    >
                      Aprobar
                    </Boton>
                    <AccionConMotivo
                      texto="Rechazar"
                      etiquetaAccesible={`Rechazar «${regla.nombre}»`}
                      textoConfirmar="Confirmar rechazo"
                      etiquetaMotivo="Comentario del rechazo"
                      ayuda="Es obligatorio. La administración lo verá."
                      alConfirmar={(comentario) => firmar(regla, "rechazar", comentario)}
                    />
                  </div>
                )}
                {yaFirmo && (
                  <p className="text-sm text-texto-secundario">Ya firmaste esta regla.</p>
                )}
              </TarjetaRegla>
            </li>
          );
        })}
      </ul>
      {otras.length > 0 && (
        <>
          <h2 className="text-lg font-semibold">Historial</h2>
          <ul className="flex flex-col gap-4" aria-label="Historial de reglas">
            {otras.map((regla) => (
              <li key={regla.id}>
                <TarjetaRegla regla={regla} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
