"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Insignia } from "@/componentes/ui/Insignia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { MENSAJE_GENERAL } from "@/lib/acceso/mensajes";
import {
  bloqueDelCodigo,
  generarCodigos,
  MAXIMO_CASAS_POR_LOTE,
  normalizarCodigo,
  revisarCodigo,
} from "@/lib/casas";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

interface Casa {
  id: string;
  codigo: string;
  bloque: string | null;
  nota_direccion: string | null;
  estado: "ocupada" | "desocupada";
}

type Resultado = { tipo: "exito" | "peligro"; texto: string } | null;

export default function PaginaCasas() {
  const [version, setVersion] = useState(0);
  const recargar = () => setVersion((v) => v + 1);
  return (
    <MarcoAdmin>
      <EncabezadoPagina
        titulo="Casas"
        descripcion="Las casas de la colonia. Los cobros mensuales se generan para las casas ocupadas."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <FormularioCasa alCrear={recargar} />
        <FormularioBloque alCrear={recargar} />
      </div>
      <ListaCasas version={version} />
    </MarcoAdmin>
  );
}

/** Una casa a la vez, con nota opcional (por ejemplo, "esquina, portón negro"). */
function FormularioCasa({ alCrear }: { alCrear: () => void }) {
  const [codigo, setCodigo] = useState("");
  const [nota, setNota] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Resultado>(null);

  async function crear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setResultado(null);
    const limpio = normalizarCodigo(codigo);
    const problema = revisarCodigo(limpio);
    setError(problema);
    if (problema) return;

    setEnviando(true);
    const { error: errorBase } = await obtenerClienteSupabase()
      .from("casas")
      .insert({
        codigo: limpio,
        bloque: bloqueDelCodigo(limpio),
        nota_direccion: nota.trim() || null,
      });
    setEnviando(false);
    if (errorBase) {
      if (errorBase.code === "23505") setError("Ya existe una casa con ese código.");
      else setResultado({ tipo: "peligro", texto: MENSAJE_GENERAL });
      return;
    }
    setResultado({ tipo: "exito", texto: `Casa ${limpio} creada.` });
    setCodigo("");
    setNota("");
    alCrear();
  }

  return (
    <Tarjeta titulo="Agregar una casa">
      <form onSubmit={crear} className="flex flex-col gap-4" noValidate>
        <Campo
          etiqueta="Código de la casa"
          ayuda="Letras, números y guiones. Ej. B-14."
          autoComplete="off"
          autoCapitalize="characters"
          value={codigo}
          error={error ?? undefined}
          onChange={(e) => setCodigo(e.target.value)}
        />
        <Campo
          etiqueta="Nota de ubicación (opcional)"
          autoComplete="off"
          value={nota}
          onChange={(e) => setNota(e.target.value)}
        />
        {resultado && (
          <Aviso tipo={resultado.tipo} anunciar>
            {resultado.texto}
          </Aviso>
        )}
        <Boton type="submit" disabled={enviando} className="self-start">
          {enviando ? "Guardando…" : "Agregar casa"}
        </Boton>
      </form>
    </Tarjeta>
  );
}

/** Un bloque completo de una vez: B-01 … B-40. Las que ya existen se respetan. */
function FormularioBloque({ alCrear }: { alCrear: () => void }) {
  const [bloque, setBloque] = useState("");
  const [desde, setDesde] = useState("1");
  const [hasta, setHasta] = useState("");
  const [conCero, setConCero] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Resultado>(null);

  const vistaPrevia = generarCodigos({
    bloque,
    desde: Number(desde),
    hasta: Number(hasta),
    conCero,
  });

  async function crear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setResultado(null);
    if (!vistaPrevia.valido) {
      setResultado({ tipo: "peligro", texto: vistaPrevia.error });
      return;
    }
    const prefijo = normalizarCodigo(bloque);
    setEnviando(true);
    const { data, error } = await obtenerClienteSupabase()
      .from("casas")
      .upsert(
        vistaPrevia.codigos.map((codigo) => ({ codigo, bloque: prefijo })),
        { onConflict: "codigo", ignoreDuplicates: true },
      )
      .select("id");
    setEnviando(false);
    if (error) {
      setResultado({ tipo: "peligro", texto: MENSAJE_GENERAL });
      return;
    }
    const creadas = data?.length ?? 0;
    const repetidas = vistaPrevia.codigos.length - creadas;
    setResultado({
      tipo: "exito",
      texto:
        `Se ${creadas === 1 ? "creó 1 casa" : `crearon ${creadas} casas`} del bloque ${prefijo}.` +
        (repetidas > 0 ? ` ${repetidas} ya existían y no se tocaron.` : ""),
    });
    setHasta("");
    alCrear();
  }

  const primera = vistaPrevia.valido ? vistaPrevia.codigos[0] : null;
  const ultima = vistaPrevia.valido ? vistaPrevia.codigos.at(-1) : null;

  return (
    <Tarjeta
      titulo="Agregar un bloque"
      descripcion={`Crea varias casas seguidas (hasta ${MAXIMO_CASAS_POR_LOTE} a la vez).`}
    >
      <form onSubmit={crear} className="grid gap-4 sm:grid-cols-3" noValidate>
        <Campo
          etiqueta="Bloque"
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="B"
          value={bloque}
          onChange={(e) => setBloque(e.target.value)}
        />
        <Campo
          etiqueta="Desde el número"
          type="number"
          inputMode="numeric"
          min={1}
          value={desde}
          onChange={(e) => setDesde(e.target.value)}
        />
        <Campo
          etiqueta="Hasta el número"
          type="number"
          inputMode="numeric"
          min={1}
          value={hasta}
          onChange={(e) => setHasta(e.target.value)}
        />
        <label className="flex min-h-11 items-center gap-3 sm:col-span-3">
          <input
            type="checkbox"
            className="size-5 accent-primario"
            checked={conCero}
            onChange={(e) => setConCero(e.target.checked)}
          />
          Con cero a la izquierda (B-01 en vez de B-1)
        </label>
        <p className="text-sm text-texto-secundario sm:col-span-3" aria-live="polite">
          {primera && ultima
            ? `Se crearán ${vistaPrevia.valido ? vistaPrevia.codigos.length : 0}: ${primera} … ${ultima}`
            : "Escribe el bloque y los números para ver cuáles se crearán."}
        </p>
        {resultado && (
          <Aviso tipo={resultado.tipo} anunciar className="sm:col-span-3">
            {resultado.texto}
          </Aviso>
        )}
        <div className="sm:col-span-3">
          <Boton type="submit" disabled={enviando || !vistaPrevia.valido}>
            {enviando ? "Creando casas…" : "Crear bloque"}
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}

/** Todas las casas, con su estado. Ocupada/desocupada se cambia aquí (queda en la bitácora). */
function ListaCasas({ version }: { version: number }) {
  const [casas, setCasas] = useState<Casa[] | null>(null);
  const [error, setError] = useState(false);
  const [cambiando, setCambiando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    void obtenerClienteSupabase()
      .from("casas")
      .select("id, codigo, bloque, nota_direccion, estado")
      .order("codigo")
      .then(({ data, error: errorConsulta }) => {
        if (errorConsulta) setError(true);
        else setCasas(data);
      });
  }, [version]);

  async function cambiarEstado(casa: Casa) {
    const nuevo = casa.estado === "ocupada" ? "desocupada" : "ocupada";
    setCambiando(casa.id);
    setAviso(null);
    const { error: errorBase } = await obtenerClienteSupabase()
      .from("casas")
      .update({ estado: nuevo })
      .eq("id", casa.id);
    setCambiando(null);
    if (errorBase) {
      setAviso(MENSAJE_GENERAL);
      return;
    }
    setCasas(
      (lista) => lista?.map((c) => (c.id === casa.id ? { ...c, estado: nuevo } : c)) ?? null,
    );
  }

  const ocupadas = casas?.filter((c) => c.estado === "ocupada").length ?? 0;

  return (
    <Tarjeta
      titulo="Casas registradas"
      descripcion={casas ? `${casas.length} casas · ${ocupadas} ocupadas` : undefined}
    >
      {error && <Aviso tipo="peligro">No se pudo cargar la lista de casas.</Aviso>}
      {aviso && (
        <Aviso tipo="peligro" anunciar className="mb-3">
          {aviso}
        </Aviso>
      )}
      {!casas && !error && <Cargando />}
      {casas?.length === 0 && (
        <p className="text-texto-secundario">
          Todavía no hay casas. Agrega una o crea un bloque completo.
        </p>
      )}
      {casas && casas.length > 0 && (
        <ul className="divide-y divide-borde" aria-label="Casas">
          {casas.map((casa) => (
            <li key={casa.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-semibold">{casa.codigo}</p>
                {casa.nota_direccion && (
                  <p className="text-sm text-texto-secundario">{casa.nota_direccion}</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <Insignia
                  estado={casa.estado === "ocupada" ? "al_dia" : "pendiente"}
                  texto={casa.estado === "ocupada" ? "Ocupada" : "Desocupada"}
                />
                <Boton
                  variante="secundario"
                  disabled={cambiando === casa.id}
                  onClick={() => void cambiarEstado(casa)}
                  aria-label={`Marcar la casa ${casa.codigo} como ${
                    casa.estado === "ocupada" ? "desocupada" : "ocupada"
                  }`}
                >
                  {casa.estado === "ocupada" ? "Marcar desocupada" : "Marcar ocupada"}
                </Boton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}
