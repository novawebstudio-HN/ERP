"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Cargando } from "@/componentes/acceso/PantallaAcceso";
import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { TarjetaRegla, useReglas } from "@/componentes/descuentos/Reglas";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo, CampoAreaTexto, CampoSeleccion } from "@/componentes/ui/Campo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useAcceso } from "@/lib/acceso/sesion";
import { MENSAJE_GENERAL } from "@/lib/acceso/mensajes";
import { lempirasACentavos, mensajeDeErrorCobro } from "@/lib/cobros";
import { leerPorcentaje } from "@/lib/descuentos";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

type Resultado = { tipo: "exito" | "peligro"; texto: string } | null;

export default function PaginaDescuentos() {
  const [version, setVersion] = useState(0);
  const { reglas, error } = useReglas(version);
  const [aviso, setAviso] = useState<Resultado>(null);
  const recargar = () => setVersion((v) => v + 1);

  async function enviar(id: string, nombre: string) {
    setAviso(null);
    const { error: e } = await obtenerClienteSupabase().rpc("enviar_regla_a_firmas", {
      p_regla: id,
    });
    if (e) {
      setAviso({ tipo: "peligro", texto: mensajeDeErrorCobro(e) });
      return;
    }
    setAviso({
      tipo: "exito",
      texto: `«${nombre}» se envió a la Junta. Se activa cuando firmen presidencia, secretaría y tesorería.`,
    });
    recargar();
  }

  return (
    <MarcoAdmin>
      <EncabezadoPagina
        titulo="Descuentos"
        descripcion="Crea la regla en borrador y envíala a la Junta. Se activa solo con las tres firmas."
      />
      <FormularioRegla alCrear={recargar} />
      {aviso && (
        <Aviso tipo={aviso.tipo} anunciar>
          {aviso.texto}
        </Aviso>
      )}
      {error && <Aviso tipo="peligro">No se pudieron cargar las reglas.</Aviso>}
      {!reglas && !error && <Cargando />}
      {reglas?.length === 0 && (
        <p className="text-texto-secundario">Todavía no hay reglas de descuento.</p>
      )}
      <ul className="flex flex-col gap-4" aria-label="Reglas de descuento">
        {reglas?.map((regla) => (
          <li key={regla.id}>
            <TarjetaRegla regla={regla}>
              {regla.estado === "borrador" && (
                <Boton
                  className="self-start"
                  onClick={() => void enviar(regla.id, regla.nombre)}
                  aria-label={`Enviar «${regla.nombre}» a firmas`}
                >
                  Enviar a la Junta para firmar
                </Boton>
              )}
              {regla.estado === "activa" && (
                <p className="text-sm text-texto-secundario">
                  Una regla activa no se edita. Si hay que cambiarla, crea otra.
                </p>
              )}
            </TarjetaRegla>
          </li>
        ))}
      </ul>
    </MarcoAdmin>
  );
}

function FormularioRegla({ alCrear }: { alCrear: () => void }) {
  const acceso = useAcceso();
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [tipo, setTipo] = useState<"porcentaje" | "monto_fijo">("porcentaje");
  const [valor, setValor] = useState("");
  const [alcance, setAlcance] = useState<"todas" | "concepto" | "casas">("todas");
  const [conceptoId, setConceptoId] = useState("");
  const [casasElegidas, setCasasElegidas] = useState<string[]>([]);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [conceptos, setConceptos] = useState<{ id: string; nombre: string }[]>([]);
  const [casas, setCasas] = useState<{ id: string; codigo: string }[]>([]);
  const [resultado, setResultado] = useState<Resultado>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const cliente = obtenerClienteSupabase();
    void Promise.all([
      cliente.from("conceptos_cobro").select("id, nombre").order("nombre"),
      cliente.from("casas").select("id, codigo").order("codigo"),
    ]).then(([c, k]) => {
      setConceptos(c.data ?? []);
      setCasas(k.data ?? []);
    });
  }, []);

  async function crear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setResultado(null);
    const porcentaje = tipo === "porcentaje" ? leerPorcentaje(valor) : null;
    const monto = tipo === "monto_fijo" ? lempirasACentavos(valor) : null;
    const problema = !nombre.trim()
      ? "Escribe el nombre de la regla."
      : tipo === "porcentaje" && porcentaje === null
        ? "El porcentaje debe estar entre 1 y 100."
        : tipo === "monto_fijo" && monto === null
          ? "Escribe un monto válido, por ejemplo 50.00."
          : !desde
            ? "Elige desde cuándo aplica."
            : hasta && hasta < desde
              ? "La fecha final no puede ser antes de la inicial."
              : alcance === "concepto" && !conceptoId
                ? "Elige el concepto."
                : alcance === "casas" && casasElegidas.length === 0
                  ? "Elige al menos una casa."
                  : null;
    if (problema) {
      setResultado({ tipo: "peligro", texto: problema });
      return;
    }

    setEnviando(true);
    const cliente = obtenerClienteSupabase();
    const { data, error } = await cliente
      .from("reglas_descuento")
      .insert({
        nombre: nombre.trim(),
        descripcion: descripcion.trim() || null,
        tipo,
        porcentaje,
        monto_centavos: monto,
        alcance,
        concepto_id: alcance === "concepto" ? conceptoId : null,
        valido_desde: desde,
        valido_hasta: hasta || null,
        creado_por: acceso.usuarioId,
      })
      .select("id")
      .single();
    if (!error && data && alcance === "casas") {
      const { error: errorCasas } = await cliente
        .from("reglas_descuento_casas")
        .insert(casasElegidas.map((casa_id) => ({ regla_id: data.id, casa_id })));
      if (errorCasas) {
        setEnviando(false);
        setResultado({ tipo: "peligro", texto: MENSAJE_GENERAL });
        return;
      }
    }
    setEnviando(false);
    if (error) {
      setResultado({ tipo: "peligro", texto: MENSAJE_GENERAL });
      return;
    }
    setResultado({ tipo: "exito", texto: `Regla «${nombre.trim()}» guardada como borrador.` });
    setNombre("");
    setDescripcion("");
    setValor("");
    setCasasElegidas([]);
    alCrear();
  }

  return (
    <Tarjeta titulo="Nueva regla de descuento">
      <form onSubmit={crear} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Campo
          etiqueta="Nombre de la regla"
          autoComplete="off"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
        <CampoSeleccion
          etiqueta="Tipo de descuento"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as typeof tipo)}
        >
          <option value="porcentaje">Porcentaje</option>
          <option value="monto_fijo">Monto fijo por cargo</option>
        </CampoSeleccion>
        <Campo
          etiqueta={tipo === "porcentaje" ? "Porcentaje (%)" : "Monto por cargo (L)"}
          inputMode="decimal"
          autoComplete="off"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
        <CampoSeleccion
          etiqueta="A quién aplica"
          value={alcance}
          onChange={(e) => setAlcance(e.target.value as typeof alcance)}
        >
          <option value="todas">Todas las casas</option>
          <option value="concepto">Un concepto (ej. tren de aseo)</option>
          <option value="casas">Casas elegidas</option>
        </CampoSeleccion>
        {alcance === "concepto" && (
          <CampoSeleccion
            etiqueta="Concepto"
            value={conceptoId}
            onChange={(e) => setConceptoId(e.target.value)}
          >
            <option value="">Elige el concepto…</option>
            {conceptos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </CampoSeleccion>
        )}
        {alcance === "casas" && (
          <fieldset className="sm:col-span-2">
            <legend className="mb-2 font-medium">Casas</legend>
            <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
              {casas.map((casa) => (
                <label
                  key={casa.id}
                  className="flex min-h-11 items-center gap-2 rounded-lg border border-borde px-3"
                >
                  <input
                    type="checkbox"
                    className="size-5 accent-primario"
                    checked={casasElegidas.includes(casa.id)}
                    onChange={(e) =>
                      setCasasElegidas((lista) =>
                        e.target.checked
                          ? [...lista, casa.id]
                          : lista.filter((id) => id !== casa.id),
                      )
                    }
                  />
                  {casa.codigo}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <Campo
          etiqueta="Aplica desde"
          type="date"
          value={desde}
          onChange={(e) => setDesde(e.target.value)}
        />
        <Campo
          etiqueta="Hasta (opcional)"
          type="date"
          value={hasta}
          onChange={(e) => setHasta(e.target.value)}
        />
        <div className="sm:col-span-2">
          <CampoAreaTexto
            etiqueta="Descripción (opcional)"
            ayuda="Explica a la Junta por qué se propone."
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
          />
        </div>
        {resultado && (
          <Aviso tipo={resultado.tipo} anunciar className="sm:col-span-2">
            {resultado.texto}
          </Aviso>
        )}
        <div className="sm:col-span-2">
          <Boton type="submit" disabled={enviando}>
            {enviando ? "Guardando…" : "Guardar borrador"}
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}
