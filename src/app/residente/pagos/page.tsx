"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import {
  INSIGNIA_CARGO,
  INSIGNIA_PAGO,
  TEXTO_ESTADO_CARGO,
  TEXTO_ESTADO_PAGO,
} from "@/componentes/cobros/estados";
import { MarcoResidente } from "@/componentes/residente/MarcoResidente";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo, CampoSeleccion } from "@/componentes/ui/Campo";
import { CampoArchivo } from "@/componentes/ui/CampoArchivo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Insignia } from "@/componentes/ui/Insignia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useAcceso } from "@/lib/acceso/sesion";
import {
  centavosATexto,
  lempirasACentavos,
  NOMBRE_METODO,
  referenciaSugerida,
  revisarComprobante,
  rutaComprobante,
  TIPOS_COMPROBANTE,
} from "@/lib/cobros";
import {
  formatearFecha,
  formatearFechaHora,
  formatearLempiras,
  formatearPeriodo,
} from "@/lib/formato";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import type { Enumerado, FilaVista } from "@/lib/supabase/tipos";

type Cuenta = FilaVista<"estado_cuenta_casas">;
type Saldo = FilaVista<"saldos_cargos">;

interface Pago {
  id: string;
  monto_centavos: number;
  metodo: Enumerado<"metodo_pago">;
  referencia: string | null;
  estado: Enumerado<"estado_pago">;
  enviado_en: string;
  motivo_rechazo: string | null;
  motivo_anulacion: string | null;
  recibos_oficina: { numero_recibo: number } | null;
}

export default function PagosResidente() {
  return (
    <MarcoResidente>
      <EncabezadoPagina
        titulo="Pagos"
        descripcion="Paga por transferencia y sube tu comprobante."
      />
      <VistaPagos />
    </MarcoResidente>
  );
}

function VistaPagos() {
  const [cuentas, setCuentas] = useState<Cuenta[] | null>(null);
  const [casaId, setCasaId] = useState("");
  const [instrucciones, setInstrucciones] = useState("");
  const [version, setVersion] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    const cliente = obtenerClienteSupabase();
    void Promise.all([
      cliente.from("estado_cuenta_casas").select("*").order("codigo"),
      cliente.from("configuracion").select("valor").eq("clave", "instrucciones_pago").maybeSingle(),
    ]).then(([c, config]) => {
      if (c.error) {
        setError(true);
        return;
      }
      setCuentas(c.data);
      setCasaId((actual) => actual || (c.data[0]?.casa_id ?? ""));
      setInstrucciones(typeof config.data?.valor === "string" ? config.data.valor : "");
    });
  }, [version]);

  if (error) {
    return (
      <Aviso tipo="peligro" anunciar>
        No se pudo cargar tu información de pagos. Revisa tu conexión e intenta de nuevo.
      </Aviso>
    );
  }
  if (!cuentas) return <Cargando />;
  if (cuentas.length === 0) {
    return (
      <Aviso tipo="alerta" titulo="Tu cuenta no está vinculada a una casa">
        Habla con la administración para que te vincule con tu casa.
      </Aviso>
    );
  }

  const cuenta = cuentas.find((c) => c.casa_id === casaId) ?? cuentas[0];
  if (!cuenta) return null;
  return (
    <>
      {cuentas.length > 1 && (
        <CampoSeleccion etiqueta="Casa" value={casaId} onChange={(e) => setCasaId(e.target.value)}>
          {cuentas.map((c) => (
            <option key={c.casa_id} value={c.casa_id ?? ""}>
              {c.codigo}
            </option>
          ))}
        </CampoSeleccion>
      )}
      <FormularioComprobante
        cuenta={cuenta}
        instrucciones={instrucciones}
        alEnviar={() => setVersion((v) => v + 1)}
      />
      <CargosPendientes casaId={cuenta.casa_id ?? ""} version={version} />
      <Historial casaId={cuenta.casa_id ?? ""} version={version} />
    </>
  );
}

function FormularioComprobante({
  cuenta,
  instrucciones,
  alEnviar,
}: {
  cuenta: Cuenta;
  instrucciones: string;
  alEnviar: () => void;
}) {
  const acceso = useAcceso();
  const sugerida = referenciaSugerida(cuenta.codigo ?? "");
  const [monto, setMonto] = useState(
    cuenta.pendiente_centavos ? centavosATexto(cuenta.pendiente_centavos) : "",
  );
  const [referencia, setReferencia] = useState(sugerida);
  const [referenciaBanco, setReferenciaBanco] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [errores, setErrores] = useState<{
    monto?: string;
    archivo?: string;
    referenciaBanco?: string;
  }>({});
  const [resultado, setResultado] = useState<{ tipo: "exito" | "peligro"; texto: string } | null>(
    null,
  );
  const [enviando, setEnviando] = useState(false);
  const [claveArchivo, setClaveArchivo] = useState(0);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setResultado(null);
    const centavos = lempirasACentavos(monto);
    const numeroBanco = referenciaBanco.replace(/\D/g, "");
    const nuevos = {
      referenciaBanco:
        referenciaBanco.trim() && (numeroBanco.length < 4 || numeroBanco.length > 20)
          ? "Escribe solo el número de referencia del banco (de 4 a 20 dígitos)."
          : undefined,
      monto: centavos ? undefined : "Escribe el monto que transferiste, por ejemplo 450.00.",
      archivo: archivo
        ? (revisarComprobante(archivo) ?? undefined)
        : "Adjunta la foto o el PDF del comprobante.",
    };
    setErrores(nuevos);
    if (
      nuevos.monto ||
      nuevos.archivo ||
      nuevos.referenciaBanco ||
      !centavos ||
      !archivo ||
      !cuenta.casa_id
    )
      return;

    setEnviando(true);
    const cliente = obtenerClienteSupabase();
    const ruta = rutaComprobante(cuenta.casa_id, archivo.name, crypto.randomUUID());
    const subida = await cliente.storage
      .from("comprobantes")
      .upload(ruta, archivo, { contentType: archivo.type, upsert: false });
    if (subida.error) {
      setEnviando(false);
      setResultado({
        tipo: "peligro",
        texto: "No se pudo subir el comprobante. Revisa tu conexión e intenta de nuevo.",
      });
      return;
    }
    const { error } = await cliente.from("pagos").insert({
      casa_id: cuenta.casa_id,
      monto_centavos: centavos,
      metodo: "transferencia",
      referencia: referencia.trim() || sugerida,
      referencia_banco: numeroBanco || null,
      ruta_comprobante: ruta,
      enviado_por: acceso.usuarioId,
    });
    setEnviando(false);
    if (error) {
      setResultado({
        tipo: "peligro",
        texto: "No se pudo enviar tu pago. Revisa tu conexión e intenta de nuevo.",
      });
      return;
    }
    setResultado({
      tipo: "exito",
      texto: "¡Listo! Tu comprobante quedó en revisión. Te avisaremos aquí cuando se apruebe.",
    });
    setArchivo(null);
    setReferenciaBanco("");
    setClaveArchivo((v) => v + 1);
    alEnviar();
  }

  return (
    <Tarjeta titulo="Reportar una transferencia">
      <div className="flex flex-col gap-4">
        {instrucciones && (
          <Aviso tipo="info" titulo="Cómo pagar">
            <p className="whitespace-pre-line">{instrucciones}</p>
          </Aviso>
        )}
        <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
          <Campo
            etiqueta="Monto transferido (L)"
            inputMode="decimal"
            autoComplete="off"
            value={monto}
            error={errores.monto}
            onChange={(e) => setMonto(e.target.value)}
          />
          <Campo
            etiqueta="Referencia"
            ayuda={`Escríbela en la transferencia para que la encontremos rápido: ${sugerida}`}
            autoComplete="off"
            value={referencia}
            onChange={(e) => setReferencia(e.target.value)}
          />
          <Campo
            etiqueta="Número de referencia del banco (opcional)"
            ayuda="Sale en el comprobante como «Referencia» o «Autorización». Con él tu pago se confirma solo con el extracto del banco."
            inputMode="numeric"
            autoComplete="off"
            value={referenciaBanco}
            error={errores.referenciaBanco}
            onChange={(e) => setReferenciaBanco(e.target.value)}
          />
          <CampoArchivo
            key={claveArchivo}
            etiqueta="Foto o PDF del comprobante"
            textoBoton="Elegir comprobante"
            accept={TIPOS_COMPROBANTE.join(",")}
            ayuda="Una foto clara o captura de pantalla. Máximo 10 MB."
            onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
          />
          {errores.archivo && (
            <p className="-mt-2 text-sm font-medium text-peligro-texto">{errores.archivo}</p>
          )}
          {resultado && (
            <Aviso tipo={resultado.tipo} anunciar>
              {resultado.texto}
            </Aviso>
          )}
          <Boton type="submit" tamano="grande" anchoCompleto disabled={enviando}>
            {enviando ? "Enviando…" : "Enviar comprobante"}
          </Boton>
        </form>
      </div>
    </Tarjeta>
  );
}

function CargosPendientes({ casaId, version }: { casaId: string; version: number }) {
  const [saldos, setSaldos] = useState<Saldo[] | null>(null);
  const [conceptos, setConceptos] = useState<Record<string, string>>({});

  useEffect(() => {
    const cliente = obtenerClienteSupabase();
    void Promise.all([
      cliente
        .from("saldos_cargos")
        .select("*")
        .eq("casa_id", casaId)
        .gt("saldo_centavos", 0)
        .order("periodo"),
      cliente.from("conceptos_cobro").select("id, nombre"),
    ]).then(([s, c]) => {
      setSaldos(s.data ?? []);
      setConceptos(Object.fromEntries((c.data ?? []).map((x) => [x.id, x.nombre])));
    });
  }, [casaId, version]);

  if (!saldos) return <Cargando />;
  return (
    <Tarjeta titulo="Lo que debes" descripcion="Tus pagos se aplican primero a lo más antiguo.">
      {saldos.length === 0 ? (
        <p className="text-texto-secundario">No tienes cargos pendientes. ¡Gracias!</p>
      ) : (
        <ul className="divide-y divide-borde">
          {saldos.map((s) => {
            const estado = s.estado ?? "pendiente";
            return (
              <li
                key={s.cargo_id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div>
                  <p className="font-semibold">
                    {conceptos[s.concepto_id ?? ""] ?? "Cargo"} ·{" "}
                    {formatearPeriodo(s.periodo ?? "")}
                  </p>
                  <p className="text-sm text-texto-secundario">
                    {formatearLempiras(s.saldo_centavos ?? 0)} · vence{" "}
                    {formatearFecha(s.fecha_vencimiento ?? "")}
                  </p>
                </div>
                <Insignia
                  estado={s.vencido ? "vencido" : INSIGNIA_CARGO[estado]}
                  texto={s.vencido ? "Vencido" : TEXTO_ESTADO_CARGO[estado]}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Tarjeta>
  );
}

function Historial({ casaId, version }: { casaId: string; version: number }) {
  const [pagos, setPagos] = useState<Pago[] | null>(null);

  useEffect(() => {
    void obtenerClienteSupabase()
      .from("pagos")
      .select(
        "id, monto_centavos, metodo, referencia, estado, enviado_en, motivo_rechazo, motivo_anulacion, recibos_oficina(numero_recibo)",
      )
      .eq("casa_id", casaId)
      .order("enviado_en", { ascending: false })
      .limit(50)
      .returns<Pago[]>()
      .then(({ data }) => setPagos(data ?? []));
  }, [casaId, version]);

  if (!pagos) return <Cargando />;
  return (
    <Tarjeta titulo="Historial de pagos">
      {pagos.length === 0 ? (
        <p className="text-texto-secundario">Todavía no hay pagos registrados.</p>
      ) : (
        <ul className="divide-y divide-borde" aria-label="Historial de pagos">
          {pagos.map((p) => (
            <li key={p.id} className="flex flex-col gap-1 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  {formatearLempiras(p.monto_centavos)} · {NOMBRE_METODO[p.metodo]}
                </p>
                <Insignia estado={INSIGNIA_PAGO[p.estado]} texto={TEXTO_ESTADO_PAGO[p.estado]} />
              </div>
              <p className="text-sm text-texto-secundario">
                {formatearFechaHora(p.enviado_en)}
                {p.referencia ? ` · ${p.referencia}` : ""}
                {p.recibos_oficina
                  ? ` · recibo N.º ${String(p.recibos_oficina.numero_recibo).padStart(6, "0")}`
                  : ""}
              </p>
              {p.motivo_rechazo && (
                <p className="text-sm text-peligro-texto">Motivo del rechazo: {p.motivo_rechazo}</p>
              )}
              {p.motivo_anulacion && (
                <p className="text-sm text-peligro-texto">Anulado: {p.motivo_anulacion}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}
