"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton, clasesBoton } from "@/componentes/ui/Boton";
import { Campo, CampoSeleccion } from "@/componentes/ui/Campo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import {
  centavosATexto,
  enlaceCorreo,
  enlaceWhatsApp,
  lempirasACentavos,
  mensajeDeErrorCobro,
  textoRecibo,
} from "@/lib/cobros";
import { formatearFechaHora, formatearLempiras } from "@/lib/formato";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import type { FilaVista } from "@/lib/supabase/tipos";

type Cuenta = FilaVista<"estado_cuenta_casas">;

interface Recibo {
  numero: number;
  casa: string;
  montoCentavos: number;
  fecha: string;
  nota: string | null;
}

interface FilaRecibo {
  numero_recibo: number;
  emitido_en: string;
  pagos: {
    monto_centavos: number;
    referencia: string | null;
    estado: string;
    casas: { codigo: string } | null;
  } | null;
}

export default function PaginaEfectivo() {
  const [version, setVersion] = useState(0);
  const [recibo, setRecibo] = useState<Recibo | null>(null);
  return (
    <MarcoAdmin>
      <EncabezadoPagina
        titulo="Efectivo en oficina"
        descripcion="Registra el pago y entrega el recibo numerado. Se aplica de una vez a los cargos más antiguos."
      />
      <FormularioEfectivo
        version={version}
        alRegistrar={(nuevo) => {
          setRecibo(nuevo);
          setVersion((v) => v + 1);
        }}
      />
      {recibo && <TarjetaRecibo recibo={recibo} />}
      <RecibosRecientes version={version} alVer={setRecibo} />
    </MarcoAdmin>
  );
}

function FormularioEfectivo({
  version,
  alRegistrar,
}: {
  version: number;
  alRegistrar: (recibo: Recibo) => void;
}) {
  const [cuentas, setCuentas] = useState<Cuenta[] | null>(null);
  const [casaId, setCasaId] = useState("");
  const [monto, setMonto] = useState("");
  const [nota, setNota] = useState("");
  const [errorMonto, setErrorMonto] = useState<string | null>(null);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    void obtenerClienteSupabase()
      .from("estado_cuenta_casas")
      .select("*")
      .order("codigo")
      .then(({ data, error }) => {
        if (error) setErrorGeneral("No se pudo cargar la lista de casas.");
        else setCuentas(data);
      });
  }, [version]);

  const seleccionada = useMemo(
    () => cuentas?.find((c) => c.casa_id === casaId) ?? null,
    [cuentas, casaId],
  );

  function elegirCasa(id: string) {
    setCasaId(id);
    const cuenta = cuentas?.find((c) => c.casa_id === id);
    // Se sugiere lo que debe; la persona puede pagar más (adelanto) o menos (abono).
    if (cuenta?.pendiente_centavos) setMonto(centavosATexto(cuenta.pendiente_centavos));
  }

  async function registrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErrorGeneral(null);
    if (!seleccionada) {
      setErrorGeneral("Elige la casa.");
      return;
    }
    const centavos = lempirasACentavos(monto);
    setErrorMonto(centavos ? null : "Escribe un monto válido, por ejemplo 450.00.");
    if (!centavos) return;

    setEnviando(true);
    const { data, error } = await obtenerClienteSupabase().rpc("registrar_efectivo", {
      p_casa: seleccionada.casa_id!,
      p_monto_centavos: centavos,
      p_nota: nota.trim() || undefined,
    });
    setEnviando(false);
    const fila = data?.[0];
    if (error || !fila) {
      setErrorGeneral(error ? mensajeDeErrorCobro(error) : "No se pudo registrar el pago.");
      return;
    }
    alRegistrar({
      numero: fila.numero_recibo,
      casa: seleccionada.codigo ?? "",
      montoCentavos: centavos,
      fecha: new Date().toISOString(),
      nota: nota.trim() || null,
    });
    setCasaId("");
    setMonto("");
    setNota("");
  }

  if (!cuentas && !errorGeneral) return <Cargando />;

  return (
    <Tarjeta titulo="Registrar pago en efectivo">
      <form onSubmit={registrar} className="grid gap-4 sm:grid-cols-2" noValidate>
        <CampoSeleccion etiqueta="Casa" value={casaId} onChange={(e) => elegirCasa(e.target.value)}>
          <option value="">Elige la casa…</option>
          {cuentas?.map((c) => (
            <option key={c.casa_id} value={c.casa_id ?? ""}>
              {c.codigo}
            </option>
          ))}
        </CampoSeleccion>
        <Campo
          etiqueta="Monto en lempiras"
          inputMode="decimal"
          autoComplete="off"
          placeholder="450.00"
          value={monto}
          error={errorMonto ?? undefined}
          onChange={(e) => setMonto(e.target.value)}
        />
        {seleccionada && (
          <p className="text-sm text-texto-secundario sm:col-span-2" aria-live="polite">
            {seleccionada.codigo} debe {formatearLempiras(seleccionada.pendiente_centavos ?? 0)}
            {seleccionada.vencido_centavos
              ? ` (${formatearLempiras(seleccionada.vencido_centavos)} vencido)`
              : ""}
            {seleccionada.saldo_a_favor_centavos
              ? ` y tiene ${formatearLempiras(seleccionada.saldo_a_favor_centavos)} a favor`
              : ""}
            .
          </p>
        )}
        <div className="sm:col-span-2">
          <Campo
            etiqueta="Nota (opcional)"
            autoComplete="off"
            placeholder="Ej.: pagó doña Marta, diciembre"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />
        </div>
        {errorGeneral && (
          <Aviso tipo="peligro" anunciar className="sm:col-span-2">
            {errorGeneral}
          </Aviso>
        )}
        <div className="sm:col-span-2">
          <Boton type="submit" disabled={enviando}>
            {enviando ? "Registrando…" : "Registrar y emitir recibo"}
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}

function TarjetaRecibo({ recibo }: { recibo: Recibo }) {
  const texto = textoRecibo(recibo);
  return (
    <Tarjeta titulo={`Recibo N.º ${String(recibo.numero).padStart(6, "0")}`}>
      <div className="flex flex-col gap-4">
        <Aviso tipo="exito" anunciar>
          Pago de {formatearLempiras(recibo.montoCentavos)} registrado para la casa {recibo.casa}.
        </Aviso>
        <pre className="recibo-imprimible overflow-x-auto rounded-lg bg-fondo p-4 font-sans text-base whitespace-pre-wrap">
          {texto}
        </pre>
        <div className="flex flex-wrap gap-2">
          <a
            href={enlaceWhatsApp(texto)}
            target="_blank"
            rel="noreferrer"
            className={clasesBoton({ variante: "primario" })}
          >
            Enviar por WhatsApp
          </a>
          <a
            href={enlaceCorreo(`Recibo ${recibo.numero} — Colonia Las Colinas`, texto)}
            className={clasesBoton({ variante: "secundario" })}
          >
            Enviar por correo
          </a>
          <Boton variante="secundario" onClick={() => window.print()}>
            Imprimir
          </Boton>
        </div>
      </div>
    </Tarjeta>
  );
}

function RecibosRecientes({ version, alVer }: { version: number; alVer: (r: Recibo) => void }) {
  const [recibos, setRecibos] = useState<FilaRecibo[] | null>(null);

  useEffect(() => {
    void obtenerClienteSupabase()
      .from("recibos_oficina")
      .select("numero_recibo, emitido_en, pagos(monto_centavos, referencia, estado, casas(codigo))")
      .order("numero_recibo", { ascending: false })
      .limit(20)
      .returns<FilaRecibo[]>()
      .then(({ data }) => setRecibos(data ?? []));
  }, [version]);

  if (!recibos || recibos.length === 0) return null;
  return (
    <Tarjeta titulo="Recibos recientes">
      <ul className="divide-y divide-borde">
        {recibos.map((r) => (
          <li
            key={r.numero_recibo}
            className="flex flex-wrap items-center justify-between gap-2 py-3"
          >
            <div>
              <p className="font-semibold">
                N.º {String(r.numero_recibo).padStart(6, "0")} · {r.pagos?.casas?.codigo} ·{" "}
                {formatearLempiras(r.pagos?.monto_centavos ?? 0)}
              </p>
              <p className="text-sm text-texto-secundario">
                {formatearFechaHora(r.emitido_en)}
                {r.pagos?.estado === "anulado" ? " · ANULADO" : ""}
              </p>
            </div>
            <Boton
              variante="fantasma"
              aria-label={`Ver el recibo ${r.numero_recibo}`}
              onClick={() =>
                alVer({
                  numero: r.numero_recibo,
                  casa: r.pagos?.casas?.codigo ?? "",
                  montoCentavos: r.pagos?.monto_centavos ?? 0,
                  fecha: r.emitido_en,
                  nota: r.pagos?.referencia ?? null,
                })
              }
            >
              Ver recibo
            </Boton>
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}
