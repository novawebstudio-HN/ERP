"use client";

import { useEffect, useState } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { Aviso } from "@/componentes/ui/Aviso";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { NOMBRE_DEL_ROL, type Rol } from "@/lib/acceso/destino";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

const NOMBRE_DEL_CARGO: Record<string, string> = {
  presidente: "Presidencia",
  secretario: "Secretaría",
  tesorero: "Tesorería",
};

interface Persona {
  id: string;
  nombre_completo: string;
  correo: string | null;
  roles_usuario: { rol: Rol; cargo_junta: string | null; activo: boolean }[];
  residencias: { fecha_fin: string | null; casas: { codigo: string } | null }[];
}

/** Personas con cuenta, sus roles y sus casas vigentes. */
export function ListaPersonas({ version }: { version: number }) {
  const [personas, setPersonas] = useState<Persona[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    void obtenerClienteSupabase()
      .from("perfiles")
      .select(
        "id, nombre_completo, correo, roles_usuario(rol, cargo_junta, activo), residencias(fecha_fin, casas(codigo))",
      )
      .order("nombre_completo")
      .then(({ data, error: errorConsulta }) => {
        if (errorConsulta) setError(true);
        else setPersonas(data as unknown as Persona[]);
      });
  }, [version]);

  return (
    <Tarjeta titulo="Personas con acceso">
      {error && <Aviso tipo="peligro">No se pudo cargar la lista de personas.</Aviso>}
      {!personas && !error && <Cargando />}
      {personas && (
        <ul className="divide-y divide-borde">
          {personas.map((persona) => {
            const roles = persona.roles_usuario.filter((r) => r.activo);
            const casas = persona.residencias
              .filter((r) => r.fecha_fin === null && r.casas)
              .map((r) => r.casas!.codigo);
            return (
              <li key={persona.id} className="flex flex-wrap justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="font-semibold">{persona.nombre_completo || "(sin nombre)"}</p>
                  <p className="truncate text-sm text-texto-secundario">{persona.correo}</p>
                </div>
                <p className="text-sm">
                  {roles
                    .map((r) =>
                      r.cargo_junta
                        ? `${NOMBRE_DEL_ROL[r.rol]} (${NOMBRE_DEL_CARGO[r.cargo_junta] ?? r.cargo_junta})`
                        : NOMBRE_DEL_ROL[r.rol],
                    )
                    .join(" · ") || "Sin rol"}
                  {casas.length > 0 && ` · Casa ${casas.join(", ")}`}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Tarjeta>
  );
}
