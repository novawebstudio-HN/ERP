"use client";

import { useCallback, useEffect, useState } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { AccionConMotivo } from "@/componentes/cobros/AccionConMotivo";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { CampoArchivo } from "@/componentes/ui/CampoArchivo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import {
  depositosRecibidos,
  ExtractoInvalidoError,
  huellaDelArchivo,
  leerExtractoBac,
  mensajeExtractoInvalido,
  movimientosParaImportar,
  ultimos4DeLaCuenta,
  type Extracto,
} from "@/lib/banco/extracto-bac";
import { mensajeDeErrorCobro } from "@/lib/cobros";
import { formatearFecha, formatearLempiras } from "@/lib/formato";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

interface Movimiento {
  id: string;
  fecha: string;
  referencia: string | null;
  descripcion: string | null;
  monto_centavos: number;
}

interface PagoSinRespaldo {
  id: string;
  monto_centavos: number;
  referencia: string | null;
  referencia_banco: string | null;
  enviado_en: string;
  casas: { codigo: string } | null;
}

interface Sugerencia {
  pago: PagoSinRespaldo;
  movimiento: Movimiento;
  mismaReferencia: boolean;
}

interface Conciliacion {
  id: string;
  tipo: "automatica" | "manual";
  hecha_en: string;
  pagos: PagoSinRespaldo | null;
  movimientos_bancarios: Movimiento | null;
}

interface Archivo {
  nombre: string;
  bytes: Uint8Array;
  extracto: Extracto;
}

const MOVIMIENTO = "id, fecha, referencia, descripcion, monto_centavos";
const PAGO = "id, monto_centavos, referencia, referencia_banco, enviado_en, casas(codigo)";

/** Importar el extracto del BAC y conciliar las transferencias contra él. */
export default function Conciliacion() {
  const [version, setVersion] = useState(0);
  const [aviso, setAviso] = useState<{ tipo: "exito" | "peligro"; texto: string } | null>(null);
  const recargar = useCallback(() => setVersion((v) => v + 1), []);

  return (
    <MarcoAdmin>
      <EncabezadoPagina
        titulo="Conciliación con el banco"
        descripcion="Una transferencia queda verificada cuando un depósito del extracto del BAC la respalda. Las coincidencias exactas (mismo monto y mismo número de referencia del banco) se confirman solas."
      />
      {aviso && (
        <Aviso tipo={aviso.tipo} anunciar>
          {aviso.texto}
        </Aviso>
      )}
      <ImportarExtracto
        alTerminar={(texto) => {
          setAviso({ tipo: "exito", texto });
          recargar();
        }}
      />
      <Pendientes
        version={version}
        alCambiar={(texto, tipo = "exito") => {
          setAviso({ tipo, texto });
          recargar();
        }}
      />
    </MarcoAdmin>
  );
}

function ImportarExtracto({ alTerminar }: { alTerminar: (texto: string) => void }) {
  const [archivo, setArchivo] = useState<Archivo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [clave, setClave] = useState(0);

  async function elegir(elegido: File | undefined) {
    setArchivo(null);
    setError(null);
    if (!elegido) return;
    if (elegido.size > 5 * 1024 * 1024) {
      setError("El archivo pesa demasiado para ser un extracto. Descarga un mes a la vez.");
      return;
    }
    const bytes = new Uint8Array(await elegido.arrayBuffer());
    try {
      setArchivo({ nombre: elegido.name, bytes, extracto: leerExtractoBac(bytes) });
    } catch (e) {
      if (e instanceof ExtractoInvalidoError) setError(mensajeExtractoInvalido(e.motivo));
      else setError("No se pudo leer el archivo.");
    }
  }

  async function importar() {
    if (!archivo) return;
    setEnviando(true);
    setError(null);
    const { data, error: e } = await obtenerClienteSupabase().rpc("importar_extracto", {
      p_nombre_archivo: archivo.nombre,
      p_hash_archivo: await huellaDelArchivo(archivo.bytes),
      p_cuenta: archivo.extracto.cuenta.cuenta,
      p_saldo_inicial_centavos: archivo.extracto.cuenta.saldoInicialCentavos,
      p_movimientos: movimientosParaImportar(archivo.extracto),
    });
    setEnviando(false);
    if (e) {
      setError(mensajeDeErrorCobro(e));
      return;
    }
    const r = data as {
      nuevos: number;
      repetidos: number;
      depositos_nuevos: number;
      verificados: number;
    };
    setArchivo(null);
    setClave((v) => v + 1);
    alTerminar(
      `Extracto importado: ${r.nuevos} movimiento(s) nuevo(s)` +
        (r.repetidos ? ` y ${r.repetidos} que ya estaban` : "") +
        `. ${r.verificados === 1 ? "1 transferencia quedó verificada" : `${r.verificados} transferencias quedaron verificadas`} con el banco.`,
    );
  }

  const depositos = archivo ? depositosRecibidos(archivo.extracto) : [];
  const fechas = archivo?.extracto.movimientos.map((m) => m.fecha).sort() ?? [];
  const primera = fechas.at(0);
  const ultima = fechas.at(-1);

  return (
    <Tarjeta
      titulo="Importar extracto del BAC"
      descripcion="Descárgalo desde la banca en línea del BAC en formato CSV y súbelo sin abrirlo ni modificarlo."
    >
      <div className="flex flex-col gap-4">
        <CampoArchivo
          key={clave}
          etiqueta="Archivo del extracto (CSV)"
          textoBoton="Elegir extracto"
          accept=".csv,text/csv"
          onChange={(e) => void elegir(e.target.files?.[0])}
        />
        {error && (
          <Aviso tipo="peligro" anunciar>
            {error}
          </Aviso>
        )}
        {archivo && (
          <div className="flex flex-col gap-3" aria-label="Resumen del extracto">
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-texto-secundario">Cuenta</dt>
                <dd className="font-semibold">•••• {ultimos4DeLaCuenta(archivo.extracto)}</dd>
              </div>
              <div>
                <dt className="text-texto-secundario">Fechas</dt>
                <dd className="font-semibold">
                  {primera && ultima
                    ? `${formatearFecha(primera)} – ${formatearFecha(ultima)}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-texto-secundario">Movimientos</dt>
                <dd className="font-semibold">{archivo.extracto.movimientos.length}</dd>
              </div>
              <div>
                <dt className="text-texto-secundario">Depósitos</dt>
                <dd className="font-semibold">
                  {depositos.length} ·{" "}
                  {formatearLempiras(depositos.reduce((t, m) => t + m.creditoCentavos, 0))}
                </dd>
              </div>
            </dl>
            <Aviso tipo="info">
              Los saldos del archivo cuadran. Revisa que sea la cuenta correcta.
            </Aviso>
            <Boton className="self-start" disabled={enviando} onClick={() => void importar()}>
              {enviando ? "Importando…" : "Importar y conciliar"}
            </Boton>
          </div>
        )}
      </div>
    </Tarjeta>
  );
}

function describirPago(pago: PagoSinRespaldo | null): string {
  if (!pago) return "";
  return `Casa ${pago.casas?.codigo ?? ""} · ${formatearLempiras(pago.monto_centavos)} · reportado el ${formatearFecha(pago.enviado_en)}`;
}

function describirMovimiento(m: Movimiento | null): string {
  if (!m) return "";
  return `${formatearFecha(m.fecha)} · ref. ${m.referencia ?? "—"} · ${m.descripcion ?? ""}`;
}

function Pendientes({
  version,
  alCambiar,
}: {
  version: number;
  alCambiar: (texto: string, tipo?: "exito" | "peligro") => void;
}) {
  const [datos, setDatos] = useState<{
    sugerencias: Sugerencia[];
    sinRespaldo: PagoSinRespaldo[];
    depositos: Movimiento[];
    verificados: Conciliacion[];
  } | null>(null);
  const [error, setError] = useState(false);
  const [buscando, setBuscando] = useState(false);

  useEffect(() => {
    const cliente = obtenerClienteSupabase();
    void (async () => {
      const [sugerencias, sinRespaldo, movimientos, verificados] = await Promise.all([
        cliente.rpc("sugerencias_conciliacion"),
        cliente
          .from("pagos")
          .select(PAGO)
          .eq("metodo", "transferencia")
          .eq("estado", "aprobado")
          .is("movimiento_bancario_id", null)
          .order("enviado_en")
          .returns<PagoSinRespaldo[]>(),
        cliente
          .from("movimientos_bancarios")
          .select(`${MOVIMIENTO}, pagos(id)`)
          .gt("monto_centavos", 0)
          .order("fecha", { ascending: false })
          .limit(300)
          .returns<(Movimiento & { pagos: { id: string } | null })[]>(),
        cliente
          .from("conciliaciones")
          .select(`id, tipo, hecha_en, pagos(${PAGO}), movimientos_bancarios(${MOVIMIENTO})`)
          .is("deshecha_en", null)
          .order("hecha_en", { ascending: false })
          .limit(30)
          .returns<Conciliacion[]>(),
      ]);
      if (sugerencias.error || sinRespaldo.error || movimientos.error || verificados.error) {
        setError(true);
        return;
      }
      const pagos = new Map(sinRespaldo.data.map((p) => [p.id, p]));
      const libres = movimientos.data.filter((m) => !m.pagos);
      const porId = new Map(libres.map((m) => [m.id, m]));
      setError(false);
      setDatos({
        sugerencias: sugerencias.data.flatMap((s) => {
          const pago = pagos.get(s.pago_id);
          const movimiento = porId.get(s.movimiento_id);
          return pago && movimiento
            ? [{ pago, movimiento, mismaReferencia: s.misma_referencia }]
            : [];
        }),
        sinRespaldo: sinRespaldo.data,
        depositos: libres,
        verificados: verificados.data,
      });
    })();
  }, [version]);

  async function confirmar(s: Sugerencia) {
    const { error: e } = await obtenerClienteSupabase().rpc("verificar_con_movimiento", {
      p_pago: s.pago.id,
      p_movimiento: s.movimiento.id,
    });
    if (e) alCambiar(mensajeDeErrorCobro(e), "peligro");
    else alCambiar(`Pago de la casa ${s.pago.casas?.codigo ?? ""} verificado con el banco.`);
  }

  async function deshacer(c: Conciliacion, motivo: string) {
    if (!c.pagos) return "No se encontró el pago.";
    const { error: e } = await obtenerClienteSupabase().rpc("deshacer_verificacion", {
      p_pago: c.pagos.id,
      p_motivo: motivo,
    });
    if (e) return mensajeDeErrorCobro(e);
    alCambiar(`Se deshizo la verificación del pago de la casa ${c.pagos.casas?.codigo ?? ""}.`);
    return null;
  }

  async function buscarDeNuevo() {
    setBuscando(true);
    const { data, error: e } = await obtenerClienteSupabase().rpc("conciliar_pendientes");
    setBuscando(false);
    if (e) alCambiar(mensajeDeErrorCobro(e), "peligro");
    else
      alCambiar(
        data
          ? `${data === 1 ? "1 transferencia quedó verificada" : `${data} transferencias quedaron verificadas`}.`
          : "No hubo coincidencias exactas nuevas.",
      );
  }

  if (error) return <Aviso tipo="peligro">No se pudo cargar la conciliación.</Aviso>;
  if (!datos) return <Cargando />;

  return (
    <>
      <Tarjeta
        titulo="Sugerencias para revisar"
        descripcion="Mismo monto y fechas cercanas. Confírmalas solo si estás seguro de que el depósito es de ese pago."
      >
        {datos.sugerencias.length === 0 ? (
          <p className="text-texto-secundario">No hay sugerencias pendientes.</p>
        ) : (
          <ul className="flex flex-col gap-3" aria-label="Sugerencias de conciliación">
            {datos.sugerencias.map((s) => (
              <li
                key={`${s.pago.id}-${s.movimiento.id}`}
                className="flex flex-col gap-2 rounded-lg border border-borde p-3"
              >
                <p className="font-semibold">{describirPago(s.pago)}</p>
                <p className="text-sm text-texto-secundario">
                  Depósito: {describirMovimiento(s.movimiento)}
                  {s.mismaReferencia ? " · misma referencia del banco" : ""}
                </p>
                <Boton
                  variante="secundario"
                  className="self-start"
                  aria-label={`Confirmar que el depósito ${s.movimiento.referencia ?? ""} es el pago de la casa ${s.pago.casas?.codigo ?? ""}`}
                  onClick={() => void confirmar(s)}
                >
                  Confirmar
                </Boton>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <Tarjeta
        titulo="Transferencias aprobadas sin respaldo del banco"
        descripcion="Se aprobaron por el comprobante, pero todavía no aparecen en un extracto importado."
        acciones={
          <Boton variante="secundario" disabled={buscando} onClick={() => void buscarDeNuevo()}>
            {buscando ? "Buscando…" : "Volver a buscar"}
          </Boton>
        }
      >
        {datos.sinRespaldo.length === 0 ? (
          <p className="text-texto-secundario">
            Todas las transferencias aprobadas tienen respaldo.
          </p>
        ) : (
          <ul className="divide-y divide-borde" aria-label="Transferencias sin respaldo">
            {datos.sinRespaldo.map((p) => (
              <li key={p.id} className="py-2">
                {describirPago(p)}
                <span className="text-sm text-texto-secundario">
                  {" "}
                  · ref. del banco {p.referencia_banco ?? "no indicada"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <Tarjeta
        titulo="Depósitos sin pago"
        descripcion="Dinero que entró a la cuenta y ningún pago reclama. Puede que la persona no haya reportado su transferencia."
      >
        {datos.depositos.length === 0 ? (
          <p className="text-texto-secundario">No hay depósitos sin pago.</p>
        ) : (
          <ul className="divide-y divide-borde" aria-label="Depósitos sin pago">
            {datos.depositos.map((m) => (
              <li key={m.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{describirMovimiento(m)}</span>
                <span className="font-semibold">{formatearLempiras(m.monto_centavos)}</span>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <Tarjeta titulo="Verificadas recientemente">
        {datos.verificados.length === 0 ? (
          <p className="text-texto-secundario">Todavía no hay transferencias verificadas.</p>
        ) : (
          <ul className="flex flex-col gap-3" aria-label="Transferencias verificadas">
            {datos.verificados.map((c) => (
              <li key={c.id} className="flex flex-col gap-2 border-b border-borde pb-3">
                <p className="font-semibold">{describirPago(c.pagos)}</p>
                <p className="text-sm text-texto-secundario">
                  {c.tipo === "automatica" ? "Automática" : "Confirmada a mano"} · Depósito:{" "}
                  {describirMovimiento(c.movimientos_bancarios)}
                </p>
                <AccionConMotivo
                  texto="Deshacer"
                  etiquetaAccesible={`Deshacer la verificación del pago de la casa ${c.pagos?.casas?.codigo ?? ""}`}
                  textoConfirmar="Deshacer verificación"
                  etiquetaMotivo="Por qué se deshace"
                  ayuda="El pago sigue aprobado; solo deja de contar como respaldado por el banco. Queda en la bitácora."
                  alConfirmar={(motivo) => deshacer(c, motivo)}
                />
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
    </>
  );
}
