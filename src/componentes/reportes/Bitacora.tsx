"use client";

import { useEffect, useState } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo, CampoSeleccion } from "@/componentes/ui/Campo";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { crearExcel, descargarArchivo, TIPO_EXCEL } from "@/lib/excel";
import { formatearFechaHora } from "@/lib/formato";
import { nombreArchivo, rangoEnHonduras } from "@/lib/reportes";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

/** Nombre para mostrar de cada tabla que se registra en la bitácora. */
export const NOMBRE_ENTIDAD: Record<string, string> = {
  pagos: "Pagos",
  cargos: "Cargos",
  asignaciones_pago: "Pagos aplicados a cargos",
  recibos_oficina: "Recibos de efectivo",
  conceptos_cobro: "Conceptos de cobro",
  reglas_descuento: "Reglas de descuento",
  reglas_descuento_casas: "Casas de una regla de descuento",
  firmas_descuento: "Firmas de descuentos",
  descuentos_aplicados: "Descuentos aplicados",
  casas: "Casas",
  perfiles: "Personas",
  residencias: "Residencias",
  roles_usuario: "Roles",
  vehiculos: "Vehículos",
  pases_acceso: "Pases",
  eventos_acceso: "Entradas y salidas",
  dispositivos_garita: "Celulares de la garita",
  extractos_bancarios: "Extractos del banco",
  movimientos_bancarios: "Movimientos del banco",
  conciliaciones: "Verificaciones con el banco",
  cierres_mes: "Cierres de mes",
  configuracion: "Configuración",
};

const POR_PAGINA = 50;
/** Campos que cambian solos y no dicen nada a quien revisa. */
const IGNORAR = new Set(["actualizado_en"]);

interface Registro {
  id: number;
  actor_id: string | null;
  accion: "insertar" | "actualizar";
  entidad: string;
  entidad_id: string | null;
  antes: Record<string, unknown> | null;
  despues: Record<string, unknown> | null;
  creado_en: string;
}

function texto(valor: unknown): string {
  if (valor === null || valor === undefined) return "—";
  if (typeof valor === "object") return JSON.stringify(valor);
  return String(valor);
}

/** Los campos que cambiaron, como "campo: antes → después". */
export function cambios(registro: Pick<Registro, "accion" | "antes" | "despues">): string[] {
  const antes = registro.antes ?? {};
  const despues = registro.despues ?? {};
  const claves = Object.keys(registro.accion === "insertar" ? despues : { ...antes, ...despues });
  return claves
    .filter((c) => !IGNORAR.has(c))
    .filter((c) => registro.accion === "insertar" || texto(antes[c]) !== texto(despues[c]))
    .map((c) =>
      registro.accion === "insertar"
        ? `${c}: ${texto(despues[c])}`
        : `${c}: ${texto(antes[c])} → ${texto(despues[c])}`,
    );
}

/** Bitácora de cambios (solo lectura) con filtros por tabla y fechas. */
export function Bitacora() {
  const [entidad, setEntidad] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [paginas, setPaginas] = useState(1);
  const [datos, setDatos] = useState<{
    clave: string;
    registros: Registro[];
    nombres: Map<string, string>;
    hayMas: boolean;
  } | null>(null);
  const [error, setError] = useState(false);
  const clave = `${entidad}|${desde}|${hasta}|${paginas}`;

  useEffect(() => {
    const cliente = obtenerClienteSupabase();
    let consulta = cliente
      .from("bitacora_auditoria")
      .select("id, actor_id, accion, entidad, entidad_id, antes, despues, creado_en")
      .order("creado_en", { ascending: false })
      .order("id", { ascending: false })
      .limit(paginas * POR_PAGINA + 1);
    if (entidad) consulta = consulta.eq("entidad", entidad);
    if (desde) consulta = consulta.gte("creado_en", rangoEnHonduras(desde, desde).inicio);
    if (hasta) consulta = consulta.lt("creado_en", rangoEnHonduras(hasta, hasta).fin);
    void consulta.returns<Registro[]>().then(async ({ data, error: e }) => {
      if (e) {
        setError(true);
        return;
      }
      const ids = [...new Set(data.map((r) => r.actor_id).filter((id): id is string => !!id))];
      const nombres = new Map<string, string>();
      if (ids.length) {
        const { data: perfiles } = await cliente
          .from("perfiles")
          .select("id, nombre_completo, correo")
          .in("id", ids);
        for (const p of perfiles ?? []) nombres.set(p.id, p.nombre_completo || p.correo || "");
      }
      setError(false);
      setDatos({
        clave: `${entidad}|${desde}|${hasta}|${paginas}`,
        registros: data.slice(0, paginas * POR_PAGINA),
        nombres,
        hayMas: data.length > paginas * POR_PAGINA,
      });
    });
  }, [entidad, desde, hasta, paginas]);

  const actual = datos?.clave === clave ? datos : null;
  const quien = (r: Registro) =>
    r.actor_id ? (actual?.nombres.get(r.actor_id) ?? "Persona usuaria") : "El sistema";

  function exportar() {
    if (!actual) return;
    descargarArchivo(
      crearExcel([
        {
          nombre: "Bitácora",
          columnas: [
            { titulo: "Fecha" },
            { titulo: "Quién" },
            { titulo: "Acción" },
            { titulo: "Tabla" },
            { titulo: "Id" },
            { titulo: "Cambios" },
          ],
          filas: actual.registros.map((r) => [
            formatearFechaHora(r.creado_en),
            quien(r),
            r.accion === "insertar" ? "Creó" : "Cambió",
            NOMBRE_ENTIDAD[r.entidad] ?? r.entidad,
            r.entidad_id ?? "",
            cambios(r).join("\n"),
          ]),
        },
      ]),
      nombreArchivo("bitacora", desde || undefined, hasta || undefined),
      TIPO_EXCEL,
    );
  }

  return (
    <>
      <Tarjeta titulo="Filtros">
        <div className="grid gap-3 sm:grid-cols-3">
          <CampoSeleccion
            etiqueta="Qué se cambió"
            value={entidad}
            onChange={(e) => {
              setEntidad(e.target.value);
              setPaginas(1);
            }}
          >
            <option value="">Todo</option>
            {Object.entries(NOMBRE_ENTIDAD)
              .sort((a, b) => a[1].localeCompare(b[1], "es"))
              .map(([valor, nombre]) => (
                <option key={valor} value={valor}>
                  {nombre}
                </option>
              ))}
          </CampoSeleccion>
          <Campo
            etiqueta="Desde"
            type="date"
            value={desde}
            onChange={(e) => {
              setDesde(e.target.value);
              setPaginas(1);
            }}
          />
          <Campo
            etiqueta="Hasta"
            type="date"
            value={hasta}
            onChange={(e) => {
              setHasta(e.target.value);
              setPaginas(1);
            }}
          />
        </div>
      </Tarjeta>
      <Tarjeta
        titulo="Cambios registrados"
        descripcion="Cada cambio en la base queda aquí con quién lo hizo. Nadie puede editar ni borrar este registro."
        acciones={
          actual &&
          actual.registros.length > 0 && (
            <Boton
              variante="secundario"
              aria-label="Descargar Excel de la bitácora"
              onClick={exportar}
            >
              Descargar Excel
            </Boton>
          )
        }
      >
        {error ? (
          <Aviso tipo="peligro">No se pudo cargar la bitácora.</Aviso>
        ) : !actual ? (
          <Cargando />
        ) : actual.registros.length === 0 ? (
          <p className="text-texto-secundario">No hay cambios con esos filtros.</p>
        ) : (
          <div className="flex flex-col gap-3">
            <ul className="divide-y divide-borde" aria-label="Registros de la bitácora">
              {actual.registros.map((r) => {
                const lista = cambios(r);
                return (
                  <li key={r.id} className="flex flex-col gap-1 py-3">
                    <p>
                      <span className="font-semibold">{quien(r)}</span>{" "}
                      {r.accion === "insertar" ? "creó" : "cambió"} un registro de{" "}
                      <span className="font-semibold">
                        {(NOMBRE_ENTIDAD[r.entidad] ?? r.entidad).toLowerCase()}
                      </span>
                    </p>
                    <p className="text-sm text-texto-secundario">
                      {formatearFechaHora(r.creado_en)}
                    </p>
                    {lista.length > 0 && (
                      <details className="text-sm">
                        <summary className="cursor-pointer">
                          {lista.length === 1 ? "1 dato" : `${lista.length} datos`}
                        </summary>
                        <ul className="mt-1 break-all font-mono text-xs">
                          {lista.map((c) => (
                            <li key={c}>{c}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
            {actual.hayMas && (
              <Boton
                variante="secundario"
                className="self-start"
                onClick={() => setPaginas((p) => p + 1)}
              >
                Ver más
              </Boton>
            )}
          </div>
        )}
      </Tarjeta>
    </>
  );
}
