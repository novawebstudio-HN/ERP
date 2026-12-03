"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { AccionConMotivo } from "@/componentes/cobros/AccionConMotivo";
import { CodigoQR, imagenQR } from "@/componentes/garita/CodigoQR";
import { MarcoResidente } from "@/componentes/residente/MarcoResidente";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo, CampoSeleccion } from "@/componentes/ui/Campo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useAcceso } from "@/lib/acceso/sesion";
import { enlaceWhatsApp } from "@/lib/cobros";
import { formatearFechaHora } from "@/lib/formato";
import { enlaceDelPase, leerPaseSinVerificar } from "@/lib/garita/pase";
import {
  hoyEnHonduras,
  mensajeDelPase,
  normalizarPlaca,
  obtenerTokenDelPase,
  vigenciaDeVisita,
} from "@/lib/garita/visitas";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import { useAhora } from "@/lib/usar-ahora";

interface PaseVisita {
  id: string;
  casa_id: string;
  nombre_visita: string | null;
  placa: string | null;
  valido_desde: string;
  valido_hasta: string;
  uso_unico: boolean;
  revocado_en: string | null;
  motivo_revocacion: string | null;
  casas: { codigo: string } | null;
}

const sinSuscripcion = () => () => undefined;

/** ¿El celular puede compartir una imagen (WhatsApp, etc.) desde el navegador? */
function puedeCompartirArchivos(): boolean {
  if (typeof navigator.canShare !== "function") return false;
  return navigator.canShare({ files: [new File([""], "qr.png", { type: "image/png" })] });
}

function enlace(token: string): string {
  return enlaceDelPase(token, window.location.origin, process.env.NEXT_PUBLIC_RUTA_BASE ?? "");
}

export default function PaginaVisitas() {
  const [casas, setCasas] = useState<{ id: string; codigo: string }[] | null>(null);
  const [version, setVersion] = useState(0);
  const recargar = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    void obtenerClienteSupabase()
      .from("casas")
      .select("id, codigo")
      .order("codigo")
      .then(({ data }) => setCasas(data ?? []));
  }, []);

  return (
    <MarcoResidente>
      <EncabezadoPagina
        titulo="Visitas"
        descripcion="Crea un pase QR para tu visita y envíaselo por WhatsApp."
      />
      {!casas && <Cargando />}
      {casas?.length === 0 && (
        <Aviso tipo="alerta" titulo="Tu cuenta no está vinculada a una casa">
          Habla con la administración para que te vincule con tu casa.
        </Aviso>
      )}
      {casas && casas.length > 0 && (
        <>
          <NuevoPase casas={casas} alCrear={recargar} />
          <ListaPases version={version} alCambiar={recargar} />
          <MiPase casas={casas} />
        </>
      )}
    </MarcoResidente>
  );
}

// -----------------------------------------------------------------------------
// Pase listo para compartir
// -----------------------------------------------------------------------------
function PaseParaCompartir({ token, alCerrar }: { token: string; alCerrar?: () => void }) {
  const pase = leerPaseSinVerificar(token);
  const puedeCompartirImagen = useSyncExternalStore(
    sinSuscripcion,
    puedeCompartirArchivos,
    () => false,
  );
  if (!pase) return null;
  const url = enlace(token);
  const mensaje = mensajeDelPase({ ...pase, enlace: url });
  const nombreArchivo = `pase-${pase.codigoCasa}-${(pase.nombreVisita ?? "visita").replace(/\s+/g, "-")}.png`;

  async function archivoQR(): Promise<File> {
    const datos = await fetch(await imagenQR(token, 720)).then((r) => r.blob());
    return new File([datos], nombreArchivo, { type: "image/png" });
  }

  async function compartirImagen() {
    const archivo = await archivoQR();
    await navigator.share({ files: [archivo], text: mensaje }).catch(() => undefined);
  }

  async function descargar() {
    const archivo = await archivoQR();
    const enlaceDescarga = document.createElement("a");
    enlaceDescarga.href = URL.createObjectURL(archivo);
    enlaceDescarga.download = nombreArchivo;
    enlaceDescarga.click();
    URL.revokeObjectURL(enlaceDescarga.href);
  }

  return (
    <div className="flex flex-col gap-3">
      <CodigoQR
        texto={token}
        etiqueta={`Código QR del pase de ${pase.nombreVisita ?? "residente"}`}
      />
      <p className="text-center text-sm text-texto-secundario">
        Vale de {formatearFechaHora(pase.validoDesde)} a {formatearFechaHora(pase.validoHasta)}
        {pase.usoUnico ? " · un solo uso" : ""}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <a
          href={enlaceWhatsApp(mensaje)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primario px-4 font-semibold text-white hover:bg-primario-oscuro"
        >
          Enviar por WhatsApp
        </a>
        {puedeCompartirImagen && (
          <Boton variante="secundario" onClick={() => void compartirImagen()}>
            Compartir imagen
          </Boton>
        )}
        <Boton variante="secundario" onClick={() => void descargar()}>
          Descargar QR
        </Boton>
        {alCerrar && (
          <Boton variante="fantasma" onClick={alCerrar}>
            Cerrar
          </Boton>
        )}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Nuevo pase de visita
// -----------------------------------------------------------------------------
function NuevoPase({
  casas,
  alCrear,
}: {
  casas: { id: string; codigo: string }[];
  alCrear: () => void;
}) {
  const acceso = useAcceso();
  const [casaId, setCasaId] = useState(casas[0]?.id ?? "");
  const [nombre, setNombre] = useState("");
  const [placa, setPlaca] = useState("");
  const [dia, setDia] = useState(() => hoyEnHonduras());
  const [hasta, setHasta] = useState("");
  const [usoUnico, setUsoUnico] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  async function crear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    const vigencia = vigenciaDeVisita(dia, hasta || null);
    if (!nombre.trim()) return setError("Escribe el nombre de tu visita.");
    if (!vigencia) return setError("Revisa las fechas: no pueden ser de días pasados.");

    setEnviando(true);
    const { data, error: errorPase } = await obtenerClienteSupabase()
      .from("pases_acceso")
      .insert({
        casa_id: casaId,
        tipo: "visita",
        nombre_visita: nombre.trim(),
        placa: normalizarPlaca(placa),
        valido_desde: vigencia.desde.toISOString(),
        valido_hasta: vigencia.hasta.toISOString(),
        uso_unico: usoUnico,
        emitido_por: acceso.usuarioId,
      })
      .select("id")
      .single();
    if (errorPase || !data) {
      setEnviando(false);
      return setError("No se pudo crear el pase. Revisa tu conexión e intenta de nuevo.");
    }
    const firmado = await obtenerTokenDelPase(data.id);
    setEnviando(false);
    if ("error" in firmado) return setError(firmado.error);
    setToken(firmado.token);
    setNombre("");
    setPlaca("");
    setHasta("");
    alCrear();
  }

  return (
    <Tarjeta titulo="Nuevo pase de visita">
      {token ? (
        <div className="flex flex-col gap-3">
          <Aviso tipo="exito" anunciar>
            Pase listo. Envíaselo a tu visita.
          </Aviso>
          <PaseParaCompartir token={token} alCerrar={() => setToken(null)} />
        </div>
      ) : (
        <form onSubmit={crear} className="flex flex-col gap-4" noValidate>
          {casas.length > 1 && (
            <CampoSeleccion
              etiqueta="Casa"
              value={casaId}
              onChange={(e) => setCasaId(e.target.value)}
            >
              {casas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.codigo}
                </option>
              ))}
            </CampoSeleccion>
          )}
          <Campo
            etiqueta="Nombre de la visita"
            autoComplete="off"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
          <Campo
            etiqueta="Placa del vehículo (opcional)"
            autoComplete="off"
            autoCapitalize="characters"
            value={placa}
            onChange={(e) => setPlaca(e.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              etiqueta="Día de la visita"
              type="date"
              min={hoyEnHonduras()}
              value={dia}
              onChange={(e) => setDia(e.target.value)}
            />
            <Campo
              etiqueta="Hasta (opcional)"
              ayuda="Déjalo vacío si viene solo ese día."
              type="date"
              min={dia}
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
            />
          </div>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-primario"
              checked={usoUnico}
              onChange={(e) => setUsoUnico(e.target.checked)}
            />
            Sirve para entrar una sola vez
          </label>
          {error && (
            <Aviso tipo="peligro" anunciar>
              {error}
            </Aviso>
          )}
          <Boton type="submit" disabled={enviando} tamano="grande">
            {enviando ? "Creando pase…" : "Crear pase"}
          </Boton>
        </form>
      )}
    </Tarjeta>
  );
}

// -----------------------------------------------------------------------------
// Pases de visita vigentes
// -----------------------------------------------------------------------------
function ListaPases({ version, alCambiar }: { version: number; alCambiar: () => void }) {
  const [pases, setPases] = useState<PaseVisita[] | null>(null);
  const [abierto, setAbierto] = useState<{ id: string; token: string } | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "exito" | "peligro"; texto: string } | null>(null);

  useEffect(() => {
    const haceUnaSemana = new Date();
    haceUnaSemana.setDate(haceUnaSemana.getDate() - 7);
    void obtenerClienteSupabase()
      .from("pases_acceso")
      .select(
        "id, casa_id, nombre_visita, placa, valido_desde, valido_hasta, uso_unico, revocado_en, motivo_revocacion, casas(codigo)",
      )
      .eq("tipo", "visita")
      .gt("valido_hasta", haceUnaSemana.toISOString())
      .order("valido_desde", { ascending: false })
      .limit(30)
      .then(({ data }) => setPases((data as PaseVisita[] | null) ?? []));
  }, [version]);

  async function verQR(id: string) {
    setAviso(null);
    const firmado = await obtenerTokenDelPase(id);
    if ("error" in firmado) setAviso({ tipo: "peligro", texto: firmado.error });
    else setAbierto({ id, token: firmado.token });
  }

  async function revocar(pase: PaseVisita, motivo: string): Promise<string | null> {
    const { error } = await obtenerClienteSupabase()
      .from("pases_acceso")
      .update({ revocado_en: new Date().toISOString(), motivo_revocacion: motivo })
      .eq("id", pase.id);
    if (error) return "No se pudo revocar el pase. Intenta de nuevo.";
    setAviso({ tipo: "exito", texto: `Pase de ${pase.nombre_visita} revocado.` });
    if (abierto?.id === pase.id) setAbierto(null);
    alCambiar();
    return null;
  }

  const ahora = useAhora();
  return (
    <Tarjeta titulo="Mis pases de visita">
      <div className="flex flex-col gap-3">
        {aviso && (
          <Aviso tipo={aviso.tipo} anunciar>
            {aviso.texto}
          </Aviso>
        )}
        {!pases && <Cargando />}
        {pases?.length === 0 && (
          <p className="text-texto-secundario">Todavía no has creado pases de visita.</p>
        )}
        <ul className="flex flex-col gap-3" aria-label="Pases de visita">
          {pases?.map((pase) => {
            const vencido = new Date(pase.valido_hasta).getTime() <= ahora;
            const estado = pase.revocado_en ? "Revocado" : vencido ? "Vencido" : "Vigente";
            return (
              <li key={pase.id} className="flex flex-col gap-2 rounded-lg border border-borde p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">
                    {pase.nombre_visita}
                    {pase.placa ? ` · ${pase.placa}` : ""}
                  </p>
                  <span className="text-sm font-medium text-texto-secundario">{estado}</span>
                </div>
                <p className="text-sm text-texto-secundario">
                  Casa {pase.casas?.codigo} · {formatearFechaHora(pase.valido_desde)} a{" "}
                  {formatearFechaHora(pase.valido_hasta)}
                  {pase.uso_unico ? " · un solo uso" : ""}
                </p>
                {pase.motivo_revocacion && (
                  <p className="text-sm text-texto-secundario">Motivo: {pase.motivo_revocacion}</p>
                )}
                {estado === "Vigente" && (
                  <>
                    {abierto?.id === pase.id ? (
                      <PaseParaCompartir token={abierto.token} alCerrar={() => setAbierto(null)} />
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <Boton
                          variante="secundario"
                          onClick={() => void verQR(pase.id)}
                          aria-label={`Ver el QR de ${pase.nombre_visita}`}
                        >
                          Ver QR y compartir
                        </Boton>
                        <AccionConMotivo
                          texto="Revocar"
                          etiquetaAccesible={`Revocar el pase de ${pase.nombre_visita}`}
                          textoConfirmar="Confirmar revocación"
                          etiquetaMotivo="Motivo"
                          ayuda="La garita dejará de aceptar este pase."
                          variante="peligro"
                          alConfirmar={(motivo) => revocar(pase, motivo)}
                        />
                      </div>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </Tarjeta>
  );
}

// -----------------------------------------------------------------------------
// Pase del residente (personal)
// -----------------------------------------------------------------------------
const CLAVE_PASE_PROPIO = "las-colinas:pase-residente";

function suscribirAlmacen(avisar: () => void) {
  window.addEventListener("storage", avisar);
  return () => window.removeEventListener("storage", avisar);
}

function leerAlmacen(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function MiPase({ casas }: { casas: { id: string; codigo: string }[] }) {
  const acceso = useAcceso();
  const clave = `${CLAVE_PASE_PROPIO}:${acceso.usuarioId}`;
  const [nuevo, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const ahora = useAhora();

  // El último pase se guarda en el celular para mostrarlo aunque no haya señal.
  const guardado = useSyncExternalStore(
    suscribirAlmacen,
    () => leerAlmacen(clave),
    () => null,
  );
  const paseGuardado = guardado ? leerPaseSinVerificar(guardado) : null;
  const token =
    nuevo ?? (paseGuardado && paseGuardado.validoHasta.getTime() > ahora ? guardado : null);

  async function mostrar() {
    setError(null);
    setCargando(true);
    const { data, error: errorPase } = await obtenerClienteSupabase().rpc(
      "emitir_pase_residente",
      casas.length > 1 ? { p_casa: casas[0]?.id } : {},
    );
    if (errorPase || !data) {
      setCargando(false);
      setError(errorPase?.code === "22023" ? errorPase.message : "No se pudo obtener tu pase.");
      return;
    }
    const firmado = await obtenerTokenDelPase(data);
    setCargando(false);
    if ("error" in firmado) return setError(firmado.error);
    setToken(firmado.token);
    try {
      localStorage.setItem(clave, firmado.token);
    } catch {
      // Se mostrará solo mientras la página esté abierta.
    }
  }

  return (
    <Tarjeta titulo="Mi pase de residente">
      <div className="flex flex-col gap-3">
        <p className="text-texto-secundario">
          Tu código personal para entrar. Se renueva solo y queda guardado en este celular para
          mostrarlo aunque no tengas señal.
        </p>
        {token ? (
          <>
            <CodigoQR texto={token} etiqueta="Mi código QR de residente" />
            <p className="text-center text-sm text-texto-secundario">
              Vale hasta{" "}
              {formatearFechaHora(leerPaseSinVerificar(token)?.validoHasta ?? new Date())}
            </p>
            <Boton variante="fantasma" onClick={() => void mostrar()} disabled={cargando}>
              Actualizar
            </Boton>
          </>
        ) : (
          <Boton onClick={() => void mostrar()} disabled={cargando}>
            {cargando ? "Preparando…" : "Mostrar mi pase"}
          </Boton>
        )}
        {error && (
          <Aviso tipo="peligro" anunciar>
            {error}
          </Aviso>
        )}
      </div>
    </Tarjeta>
  );
}
