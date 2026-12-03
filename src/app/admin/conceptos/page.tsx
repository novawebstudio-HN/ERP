"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo, CampoAreaTexto } from "@/componentes/ui/Campo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { MENSAJE_GENERAL } from "@/lib/acceso/mensajes";
import { centavosATexto, lempirasACentavos } from "@/lib/cobros";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import type { Fila } from "@/lib/supabase/tipos";

type Concepto = Fila<"conceptos_cobro">;
type Resultado = { tipo: "exito" | "peligro"; texto: string } | null;

export default function PaginaConceptos() {
  return (
    <MarcoAdmin>
      <EncabezadoPagina
        titulo="Cobros y ajustes"
        descripcion="Montos de cada concepto, día de vencimiento e instrucciones de pago."
      />
      <Aviso tipo="info">
        Los cambios de monto aplican a los cargos que se generen desde ahora. Los cargos ya
        generados no cambian; si uno está mal, anúlalo desde el estado de cuenta de la casa.
      </Aviso>
      <ListaConceptos />
      <Ajustes />
    </MarcoAdmin>
  );
}

/** Cada concepto con su monto mensual; se puede desactivar (nada se borra). */
function ListaConceptos() {
  const [version, setVersion] = useState(0);
  const [conceptos, setConceptos] = useState<Concepto[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    void obtenerClienteSupabase()
      .from("conceptos_cobro")
      .select("*")
      .order("creado_en")
      .then(({ data, error: e }) => {
        if (e) setError(true);
        else setConceptos(data);
      });
  }, [version]);

  return (
    <Tarjeta titulo="Conceptos de cobro mensual">
      {error && <Aviso tipo="peligro">No se pudieron cargar los conceptos.</Aviso>}
      {!conceptos && !error && <Cargando />}
      <ul className="divide-y divide-borde">
        {conceptos?.map((c) => (
          <FilaConcepto key={c.id} concepto={c} alGuardar={() => setVersion((v) => v + 1)} />
        ))}
      </ul>
      <NuevoConcepto alCrear={() => setVersion((v) => v + 1)} />
    </Tarjeta>
  );
}

function FilaConcepto({ concepto, alGuardar }: { concepto: Concepto; alGuardar: () => void }) {
  const [monto, setMonto] = useState(centavosATexto(concepto.monto_predeterminado_centavos));
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado>(null);
  const [enviando, setEnviando] = useState(false);

  async function guardar(cambios: Partial<Concepto>, mensaje: string) {
    setEnviando(true);
    setResultado(null);
    const { error: e } = await obtenerClienteSupabase()
      .from("conceptos_cobro")
      .update(cambios)
      .eq("id", concepto.id);
    setEnviando(false);
    if (e) {
      setResultado({ tipo: "peligro", texto: MENSAJE_GENERAL });
      return;
    }
    setResultado({ tipo: "exito", texto: mensaje });
    alGuardar();
  }

  function guardarMonto(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const centavos = monto.trim() === "0" ? 0 : lempirasACentavos(monto);
    setError(centavos === null ? "Escribe un monto válido, por ejemplo 150.00." : null);
    if (centavos === null) return;
    void guardar(
      { monto_predeterminado_centavos: centavos },
      `Monto de ${concepto.nombre} actualizado.`,
    );
  }

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          {concepto.nombre}
          {!concepto.activo && <span className="text-texto-secundario"> (desactivado)</span>}
        </p>
        <Boton
          variante="fantasma"
          disabled={enviando}
          onClick={() =>
            void guardar(
              { activo: !concepto.activo },
              concepto.activo
                ? `${concepto.nombre} ya no se cobrará en los próximos meses.`
                : `${concepto.nombre} se cobrará otra vez desde el próximo cargo.`,
            )
          }
        >
          {concepto.activo ? "Desactivar" : "Activar"}
        </Boton>
      </div>
      <form onSubmit={guardarMonto} className="flex flex-wrap items-end gap-3" noValidate>
        <div className="w-full sm:w-48">
          <Campo
            etiqueta={`Monto mensual de ${concepto.nombre} (L)`}
            inputMode="decimal"
            autoComplete="off"
            value={monto}
            error={error ?? undefined}
            onChange={(e) => setMonto(e.target.value)}
          />
        </div>
        <Boton type="submit" variante="secundario" disabled={enviando}>
          Guardar monto
        </Boton>
      </form>
      {resultado && (
        <Aviso tipo={resultado.tipo} anunciar>
          {resultado.texto}
        </Aviso>
      )}
    </li>
  );
}

/** Código interno a partir del nombre: "Cuota de seguridad" → "cuota_de_seguridad". */
function codigoDesdeNombre(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function NuevoConcepto({ alCrear }: { alCrear: () => void }) {
  const [nombre, setNombre] = useState("");
  const [monto, setMonto] = useState("");
  const [resultado, setResultado] = useState<Resultado>(null);
  const [enviando, setEnviando] = useState(false);

  async function crear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const centavos = lempirasACentavos(monto);
    const codigo = codigoDesdeNombre(nombre);
    if (!codigo || !centavos) {
      setResultado({ tipo: "peligro", texto: "Escribe el nombre y un monto válido." });
      return;
    }
    setEnviando(true);
    const { error } = await obtenerClienteSupabase()
      .from("conceptos_cobro")
      .insert({ codigo, nombre: nombre.trim(), monto_predeterminado_centavos: centavos });
    setEnviando(false);
    if (error) {
      setResultado({
        tipo: "peligro",
        texto: error.code === "23505" ? "Ya existe un concepto con ese nombre." : MENSAJE_GENERAL,
      });
      return;
    }
    setResultado({ tipo: "exito", texto: `Concepto ${nombre.trim()} agregado.` });
    setNombre("");
    setMonto("");
    alCrear();
  }

  return (
    <form
      onSubmit={crear}
      className="mt-4 grid gap-3 border-t border-borde pt-4 sm:grid-cols-3"
      noValidate
    >
      <p className="font-semibold sm:col-span-3">Agregar un concepto</p>
      <Campo
        etiqueta="Nombre del concepto"
        autoComplete="off"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
      />
      <Campo
        etiqueta="Monto mensual (L)"
        inputMode="decimal"
        autoComplete="off"
        value={monto}
        onChange={(e) => setMonto(e.target.value)}
      />
      <div className="flex items-end">
        <Boton type="submit" variante="secundario" disabled={enviando}>
          Agregar concepto
        </Boton>
      </div>
      {resultado && (
        <Aviso tipo={resultado.tipo} anunciar className="sm:col-span-3">
          {resultado.texto}
        </Aviso>
      )}
    </form>
  );
}

/** Día de vencimiento e instrucciones de pago (tabla configuracion). */
function Ajustes() {
  const [dia, setDia] = useState<string | null>(null);
  const [instrucciones, setInstrucciones] = useState("");
  const [bloqueo, setBloqueo] = useState<boolean | null>(null);
  const [resultado, setResultado] = useState<Resultado>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    void obtenerClienteSupabase()
      .from("configuracion")
      .select("clave, valor")
      .then(({ data }) => {
        const valor = (clave: string) => data?.find((f) => f.clave === clave)?.valor;
        setDia(String(valor("dia_vencimiento") ?? 10));
        setInstrucciones(String(valor("instrucciones_pago") ?? ""));
        setBloqueo(valor("bloquear_pase_residente_con_mora") === true);
      });
  }, []);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const numero = Number(dia);
    if (!Number.isInteger(numero) || numero < 1 || numero > 28) {
      setResultado({ tipo: "peligro", texto: "El día de vencimiento debe estar entre 1 y 28." });
      return;
    }
    setEnviando(true);
    const cliente = obtenerClienteSupabase();
    const [uno, dos] = await Promise.all([
      cliente.from("configuracion").update({ valor: numero }).eq("clave", "dia_vencimiento"),
      cliente
        .from("configuracion")
        .update({ valor: instrucciones.trim() })
        .eq("clave", "instrucciones_pago"),
    ]);
    setEnviando(false);
    setResultado(
      uno.error || dos.error
        ? { tipo: "peligro", texto: MENSAJE_GENERAL }
        : { tipo: "exito", texto: "Ajustes guardados." },
    );
  }

  if (dia === null) return <Cargando />;
  return (
    <Tarjeta titulo="Ajustes de cobro">
      <form onSubmit={guardar} className="flex flex-col gap-4" noValidate>
        <div className="w-full sm:w-48">
          <Campo
            etiqueta="Día de vencimiento"
            type="number"
            inputMode="numeric"
            min={1}
            max={28}
            ayuda="Del 1 al 28. Aplica a los próximos cargos."
            value={dia}
            onChange={(e) => setDia(e.target.value)}
          />
        </div>
        <CampoAreaTexto
          etiqueta="Instrucciones para transferir"
          ayuda="El residente las ve al pagar: banco, número de cuenta y a nombre de quién."
          rows={4}
          value={instrucciones}
          onChange={(e) => setInstrucciones(e.target.value)}
        />
        <p className="text-sm text-texto-secundario">
          La mora {bloqueo ? "bloquea" : "no bloquea"} el pase QR del residente. Esta decisión está
          abierta y solo la cambia la Junta.
        </p>
        {resultado && (
          <Aviso tipo={resultado.tipo} anunciar>
            {resultado.texto}
          </Aviso>
        )}
        <Boton type="submit" disabled={enviando} className="self-start">
          {enviando ? "Guardando…" : "Guardar ajustes"}
        </Boton>
      </form>
    </Tarjeta>
  );
}
