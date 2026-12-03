"use client";

import { useEffect, useState } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { MarcoResidente } from "@/componentes/residente/MarcoResidente";
import { Aviso } from "@/componentes/ui/Aviso";
import { EnlaceBoton } from "@/componentes/ui/Boton";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Insignia } from "@/componentes/ui/Insignia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useAcceso } from "@/lib/acceso/sesion";
import { formatearLempiras } from "@/lib/formato";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import type { FilaVista } from "@/lib/supabase/tipos";

export default function InicioResidente() {
  return (
    <MarcoResidente>
      <VistaResidente />
    </MarcoResidente>
  );
}

type EstadoCuenta = FilaVista<"estado_cuenta_casas">;

function VistaResidente() {
  const acceso = useAcceso();
  const [casas, setCasas] = useState<EstadoCuenta[] | null>(null);
  const [porRevisar, setPorRevisar] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    const cliente = obtenerClienteSupabase();
    // RLS: cada residente solo recibe las casas donde vive hoy.
    void Promise.all([
      cliente.from("estado_cuenta_casas").select("*").order("codigo"),
      cliente
        .from("pagos")
        .select("id", { count: "exact", head: true })
        .eq("estado", "en_revision"),
    ]).then(([cuentas, revision]) => {
      if (cuentas.error) setError(true);
      else setCasas(cuentas.data);
      setPorRevisar(revision.count ?? 0);
    });
  }, []);

  return (
    <>
      <EncabezadoPagina titulo={acceso.nombre} descripcion="Estado de cuenta de tu casa." />
      {error && (
        <Aviso tipo="peligro" anunciar>
          No se pudo cargar el estado de tu casa. Revisa tu conexión e intenta de nuevo.
        </Aviso>
      )}
      {!casas && !error && <Cargando />}
      {casas?.length === 0 && (
        <Aviso tipo="alerta" titulo="Tu cuenta no está vinculada a una casa">
          Habla con la administración para que te vincule con tu casa.
        </Aviso>
      )}
      {casas?.map((casa) => (
        <Tarjeta key={casa.casa_id} titulo={`Casa ${casa.codigo}`}>
          <div className="flex flex-col gap-3">
            <Insignia estado={casa.en_mora ? "en_mora" : "al_dia"} className="self-start" />
            <dl className="grid grid-cols-2 gap-3">
              <Dato titulo="Por pagar" centavos={casa.pendiente_centavos} />
              <Dato titulo="Vencido" centavos={casa.vencido_centavos} />
              <Dato titulo="Saldo a favor" centavos={casa.saldo_a_favor_centavos} />
            </dl>
          </div>
        </Tarjeta>
      ))}
      {porRevisar > 0 && (
        <Aviso tipo="info">
          Tienes {porRevisar === 1 ? "un pago" : `${porRevisar} pagos`} en revisión por la
          administración.
        </Aviso>
      )}
      {!!casas?.length && (
        <div className="grid gap-3 sm:grid-cols-2">
          <EnlaceBoton href="/residente/pagos/" tamano="grande" anchoCompleto>
            Pagar o subir comprobante
          </EnlaceBoton>
          <EnlaceBoton
            href="/residente/visitas/"
            tamano="grande"
            variante="secundario"
            anchoCompleto
          >
            Crear pase de visita
          </EnlaceBoton>
        </div>
      )}
    </>
  );
}

function Dato({ titulo, centavos }: { titulo: string; centavos: number | null }) {
  return (
    <div className="rounded-lg bg-fondo p-3">
      <dt className="text-sm text-texto-secundario">{titulo}</dt>
      <dd className="text-xl font-semibold">{formatearLempiras(centavos ?? 0)}</dd>
    </div>
  );
}
