"use client";

import { useState } from "react";
import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { CampoArchivo } from "@/componentes/ui/CampoArchivo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { urlCompleta } from "@/lib/acceso/sesion";
import { descargarArchivo, leerTabla } from "@/lib/excel";
import { analizarPlantilla, plantillaCsv, type PlanImportacion } from "@/lib/importador";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import { validarInvitacion } from "../../../../supabase/functions/_compartido/invitacion";

interface Resultado {
  fila: number;
  texto: string;
  ok: boolean;
}

async function mensajeDeFuncion(error: unknown): Promise<string> {
  const respuesta = (error as { context?: unknown }).context;
  if (respuesta instanceof Response) {
    const cuerpo = (await respuesta.json().catch(() => null)) as { error?: string } | null;
    if (cuerpo?.error) return cuerpo.error;
  }
  return "No se pudo enviar la invitación.";
}

/** Carga inicial de casas y residentes desde una plantilla de Excel o CSV. */
export default function Importar() {
  const [plan, setPlan] = useState<PlanImportacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clave, setClave] = useState(0);
  const [avance, setAvance] = useState<{ hechos: number; total: number } | null>(null);
  const [resultados, setResultados] = useState<Resultado[] | null>(null);

  async function elegir(archivo: File | undefined) {
    setPlan(null);
    setError(null);
    setResultados(null);
    if (!archivo) return;
    if (archivo.size > 5 * 1024 * 1024) {
      setError("El archivo pesa demasiado. Usa la plantilla y deja solo los datos.");
      return;
    }
    try {
      const filas = leerTabla(new Uint8Array(await archivo.arrayBuffer()));
      const { data, error: e } = await obtenerClienteSupabase().from("casas").select("codigo");
      if (e) {
        setError("No se pudieron revisar las casas que ya existen.");
        return;
      }
      setPlan(analizarPlantilla(filas, new Set(data.map((c) => c.codigo))));
    } catch {
      setError("No se pudo leer el archivo. Guárdalo como Excel (.xlsx) o CSV y vuelve a subirlo.");
    }
  }

  async function importar() {
    if (!plan) return;
    const cliente = obtenerClienteSupabase();
    const lista: Resultado[] = [];
    setAvance({ hechos: 0, total: plan.personas.length });

    if (plan.casasNuevas.length) {
      const { error: e } = await cliente.from("casas").upsert(
        plan.casasNuevas.map((c) => ({ codigo: c.codigo, bloque: c.bloque, estado: c.estado })),
        { onConflict: "codigo", ignoreDuplicates: true },
      );
      if (e) {
        setAvance(null);
        setError("No se pudieron crear las casas. No se invitó a nadie.");
        return;
      }
    }

    const { data: casas, error: e } = await cliente.from("casas").select("id, codigo");
    if (e) {
      setAvance(null);
      setError("Las casas se crearon, pero no se pudieron leer para invitar a las personas.");
      return;
    }
    const idDe = new Map(casas.map((c) => [c.codigo, c.id]));

    // Una por una: si se corta a la mitad, se puede subir el mismo archivo otra
    // vez sin duplicar nada (la invitación de alguien que ya tiene cuenta solo
    // confirma su casa).
    for (const [i, p] of plan.personas.entries()) {
      const validacion = validarInvitacion({
        correo: p.correo,
        nombreCompleto: p.nombreCompleto,
        rol: "residente",
        casaId: idDe.get(p.codigoCasa),
        tipoResidencia: p.tipoResidencia,
        esContactoPrincipal: p.esContactoPrincipal,
        urlRetorno: urlCompleta("/nueva-contrasena/"),
      });
      if (!validacion.valida) {
        lista.push({ fila: p.fila, ok: false, texto: Object.values(validacion.errores).join(" ") });
      } else {
        const { data, error: fallo } = await cliente.functions.invoke<{
          perfilId: string;
          correoEnviado: boolean;
        }>("invitar-usuario", { body: validacion.invitacion });
        if (fallo) {
          lista.push({ fila: p.fila, ok: false, texto: await mensajeDeFuncion(fallo) });
        } else {
          if (p.telefono && data?.perfilId) {
            await cliente
              .from("perfiles")
              .update({ telefono: p.telefono })
              .eq("id", data.perfilId)
              .is("telefono", null);
          }
          lista.push({
            fila: p.fila,
            ok: true,
            texto: data?.correoEnviado
              ? `Invitación enviada a ${p.correo}.`
              : `${p.nombreCompleto} ya tenía cuenta: quedó en la casa ${p.codigoCasa}.`,
          });
        }
      }
      setAvance({ hechos: i + 1, total: plan.personas.length });
    }

    setAvance(null);
    setPlan(null);
    setClave((v) => v + 1);
    setResultados(lista);
  }

  const fallidos = resultados?.filter((r) => !r.ok) ?? [];

  return (
    <MarcoAdmin>
      <EncabezadoPagina
        titulo="Importar casas y residentes"
        descripcion="Para la carga inicial: llena la plantilla, súbela, revisa la vista previa y confirma. Cada persona recibe un correo para crear su contraseña."
      />
      <Tarjeta titulo="1. Descarga la plantilla">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-texto-secundario">
            Una fila por persona. Para una casa sin residentes deja vacíos los datos de la persona.
            Columnas: código de casa (por ejemplo B-14), bloque, estado de la casa (ocupada o
            desocupada), nombre completo, correo, teléfono, tipo (propietario o inquilino) y si es
            el contacto principal (sí o no).
          </p>
          <Boton
            variante="secundario"
            className="self-start"
            onClick={() =>
              descargarArchivo(plantillaCsv(), "las-colinas-plantilla-residentes.csv", "text/csv")
            }
          >
            Descargar plantilla
          </Boton>
        </div>
      </Tarjeta>

      <Tarjeta titulo="2. Sube el archivo lleno">
        <div className="flex flex-col gap-4">
          <CampoArchivo
            key={clave}
            etiqueta="Archivo (Excel o CSV)"
            textoBoton="Elegir archivo"
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => void elegir(e.target.files?.[0])}
          />
          {error && (
            <Aviso tipo="peligro" anunciar>
              {error}
            </Aviso>
          )}
        </div>
      </Tarjeta>

      {plan && (
        <Tarjeta titulo="3. Revisa y confirma">
          <div className="flex flex-col gap-4" aria-label="Vista previa de la importación">
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-borde p-3">
                <dt className="text-sm text-texto-secundario">Casas nuevas</dt>
                <dd className="text-xl font-semibold">{plan.casasNuevas.length}</dd>
              </div>
              <div className="rounded-lg border border-borde p-3">
                <dt className="text-sm text-texto-secundario">Casas que ya existían</dt>
                <dd className="text-xl font-semibold">{plan.casasExistentes}</dd>
              </div>
              <div className="rounded-lg border border-borde p-3">
                <dt className="text-sm text-texto-secundario">Personas a invitar</dt>
                <dd className="text-xl font-semibold">{plan.personas.length}</dd>
              </div>
            </dl>
            {plan.errores.length > 0 ? (
              <Aviso tipo="peligro">
                <p className="font-semibold">
                  Corrige {plan.errores.length === 1 ? "este error" : "estos errores"} en el archivo
                  y vuelve a subirlo. No se importó nada.
                </p>
                <ul className="mt-2 list-disc pl-5" aria-label="Errores del archivo">
                  {plan.errores.map((e) => (
                    <li key={`${e.fila}-${e.mensaje}`}>
                      Fila {e.fila}: {e.mensaje}
                    </li>
                  ))}
                </ul>
              </Aviso>
            ) : plan.casasNuevas.length === 0 && plan.personas.length === 0 ? (
              <Aviso tipo="info">El archivo no trae nada nuevo para importar.</Aviso>
            ) : (
              <>
                {plan.personas.length > 0 && (
                  <>
                    <ul className="max-h-80 divide-y divide-borde overflow-y-auto text-sm">
                      {plan.personas.map((p) => (
                        <li key={p.fila} className="py-2">
                          <span className="font-semibold">{p.codigoCasa}</span> · {p.nombreCompleto}{" "}
                          · {p.correo} · {p.tipoResidencia}
                          {p.esContactoPrincipal ? " · contacto principal" : ""}
                        </li>
                      ))}
                    </ul>
                    <Aviso tipo="alerta">
                      El correo que viene incluido con Supabase solo envía unos pocos mensajes por
                      hora. Para invitar a muchas personas de una vez hay que configurar un servicio
                      de correo propio (decisión abierta n.º 11). Si algunas invitaciones fallan,
                      vuelve a subir el mismo archivo más tarde: no se duplica nada.
                    </Aviso>
                  </>
                )}
                {avance ? (
                  <p role="status">
                    Invitando… {avance.hechos} de {avance.total}
                  </p>
                ) : (
                  <Boton className="self-start" onClick={() => void importar()}>
                    Importar
                  </Boton>
                )}
              </>
            )}
          </div>
        </Tarjeta>
      )}

      {resultados && (
        <Tarjeta titulo="Resultado">
          <div className="flex flex-col gap-3">
            <Aviso tipo={fallidos.length ? "alerta" : "exito"} anunciar>
              {resultados.length - fallidos.length} de {resultados.length}{" "}
              {resultados.length === 1 ? "persona quedó lista" : "personas quedaron listas"}.
              {fallidos.length > 0 &&
                " Revisa las que fallaron y vuelve a subir el archivo cuando estén corregidas."}
            </Aviso>
            {resultados.length > 0 && (
              <ul className="divide-y divide-borde text-sm" aria-label="Resultado por persona">
                {resultados.map((r) => (
                  <li
                    key={r.fila}
                    className={r.ok ? "py-2" : "py-2 font-semibold text-peligro-texto"}
                  >
                    Fila {r.fila}: {r.texto}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Tarjeta>
      )}
    </MarcoAdmin>
  );
}
