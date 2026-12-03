"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Insignia, type EstadoInsignia } from "@/componentes/ui/Insignia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import {
  aprobacionesQueFaltan,
  CARGOS_JUNTA,
  describirValor,
  describirVigencia,
  estadoDeFirmas,
  NOMBRE_CARGO,
  TEXTO_ESTADO_REGLA,
  type EstadoRegla,
  type Firma,
} from "@/lib/descuentos";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

export interface Regla {
  id: string;
  nombre: string;
  descripcion: string | null;
  tipo: "porcentaje" | "monto_fijo";
  porcentaje: number | null;
  monto_centavos: number | null;
  alcance: "todas" | "concepto" | "casas";
  valido_desde: string;
  valido_hasta: string | null;
  estado: EstadoRegla;
  creado_en: string;
  conceptos_cobro: { nombre: string } | null;
  reglas_descuento_casas: { casas: { codigo: string } | null }[];
  firmas_descuento: (Firma & { perfiles: { nombre_completo: string } | null })[];
}

const COLUMNAS =
  "id, nombre, descripcion, tipo, porcentaje, monto_centavos, alcance, valido_desde, valido_hasta, estado, creado_en, conceptos_cobro(nombre), reglas_descuento_casas(casas(codigo)), firmas_descuento(cargo_junta, decision, comentario, perfiles(nombre_completo))";

/** Todas las reglas de descuento (solo las ve el personal con MFA). */
export function useReglas(version: number) {
  const [reglas, setReglas] = useState<Regla[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    void obtenerClienteSupabase()
      .from("reglas_descuento")
      .select(COLUMNAS)
      .order("creado_en", { ascending: false })
      .returns<Regla[]>()
      .then(({ data, error: e }) => {
        if (e) setError(true);
        else setReglas(data);
      });
  }, [version]);
  return { reglas, error };
}

const INSIGNIA_REGLA: Record<EstadoRegla, EstadoInsignia> = {
  borrador: "pendiente",
  firmas_pendientes: "en_revision",
  activa: "aprobado",
  rechazada: "rechazado",
  vencida: "vencido",
};

function describirAlcance(regla: Regla): string {
  if (regla.alcance === "todas") return "Todas las casas";
  if (regla.alcance === "concepto") return `Solo ${regla.conceptos_cobro?.nombre ?? "un concepto"}`;
  const casas = regla.reglas_descuento_casas.map((c) => c.casas?.codigo).filter(Boolean);
  return casas.length ? `Casas: ${casas.join(", ")}` : "Casas: ninguna elegida todavía";
}

/** Una regla con su vigencia, alcance y cómo van las 3 firmas de la Junta. */
export function TarjetaRegla({ regla, children }: { regla: Regla; children?: ReactNode }) {
  const firmas = estadoDeFirmas(regla.firmas_descuento);
  const faltan = aprobacionesQueFaltan(regla.firmas_descuento);
  return (
    <Tarjeta
      titulo={regla.nombre}
      descripcion={regla.descripcion ?? undefined}
      acciones={
        <Insignia estado={INSIGNIA_REGLA[regla.estado]} texto={TEXTO_ESTADO_REGLA[regla.estado]} />
      }
    >
      <div className="flex flex-col gap-3">
        <dl className="grid gap-1 text-sm sm:grid-cols-[8rem_1fr]">
          <dt className="text-texto-secundario">Descuento</dt>
          <dd className="font-medium">{describirValor(regla)}</dd>
          <dt className="text-texto-secundario">A quién</dt>
          <dd className="font-medium">{describirAlcance(regla)}</dd>
          <dt className="text-texto-secundario">Vigencia</dt>
          <dd className="font-medium">
            {describirVigencia(regla.valido_desde, regla.valido_hasta)}
          </dd>
        </dl>
        {regla.estado !== "borrador" && (
          <div>
            <p className="mb-2 text-sm text-texto-secundario">
              Firmas de la Junta
              {regla.estado === "firmas_pendientes" &&
                ` · faltan ${faltan === 1 ? "1 aprobación" : `${faltan} aprobaciones`}`}
            </p>
            <ul className="flex flex-wrap gap-2" aria-label={`Firmas de ${regla.nombre}`}>
              {CARGOS_JUNTA.map((cargo) => {
                const decision = firmas[cargo];
                const firma = regla.firmas_descuento.find((f) => f.cargo_junta === cargo);
                return (
                  <li key={cargo}>
                    <Insignia
                      multilinea
                      estado={
                        decision === "aprobar"
                          ? "aprobado"
                          : decision === "rechazar"
                            ? "rechazado"
                            : "pendiente"
                      }
                      texto={`${NOMBRE_CARGO[cargo]}: ${
                        decision === "aprobar"
                          ? "aprobó"
                          : decision === "rechazar"
                            ? `rechazó${firma?.comentario ? ` («${firma.comentario}»)` : ""}`
                            : "falta"
                      }`}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {children}
      </div>
    </Tarjeta>
  );
}
