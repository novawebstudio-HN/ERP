"use client";

import { useEffect, useState } from "react";
import { EncabezadoApp } from "@/componentes/acceso/EncabezadoApp";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { RutaProtegida } from "@/componentes/acceso/RutaProtegida";
import { Aviso } from "@/componentes/ui/Aviso";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Insignia } from "@/componentes/ui/Insignia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useAcceso } from "@/lib/acceso/sesion";
import { formatearLempiras } from "@/lib/formato";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import type { FilaVista } from "@/lib/supabase/tipos";

export default function InicioResidente() {
  return (
    <RutaProtegida rol="residente">
      <div className="min-h-dvh">
        <EncabezadoApp rol="residente" />
        <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6">
          <VistaResidente />
        </main>
      </div>
    </RutaProtegida>
  );
}

type EstadoCuenta = FilaVista<"estado_cuenta_casas">;

function VistaResidente() {
  const acceso = useAcceso();
  const [casas, setCasas] = useState<EstadoCuenta[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    // RLS: cada residente solo recibe las casas donde vive hoy.
    void obtenerClienteSupabase()
      .from("estado_cuenta_casas")
      .select("*")
      .order("codigo")
      .then(({ data, error: errorConsulta }) => {
        if (errorConsulta) setError(true);
        else setCasas(data);
      });
  }, []);

  return (
    <>
      <EncabezadoPagina
        titulo={`Hola, ${acceso.nombre}`}
        descripcion="Este es el estado de tu casa."
      />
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
      <p className="text-sm text-texto-secundario">
        Subir comprobantes, ver el historial y crear pases de visita se agregan en las próximas
        etapas.
      </p>
    </>
  );
}

function Dato({ titulo, centavos }: { titulo: string; centavos: number | null }) {
  return (
    <div className="rounded-xl bg-fondo p-3">
      <dt className="text-sm text-texto-secundario">{titulo}</dt>
      <dd className="text-xl font-bold">{formatearLempiras(centavos ?? 0)}</dd>
    </div>
  );
}
