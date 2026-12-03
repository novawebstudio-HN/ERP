"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useGarita } from "@/componentes/garita/ContextoGarita";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo, CampoSeleccion } from "@/componentes/ui/Campo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { formatearFechaHora } from "@/lib/formato";
import {
  registrarEvento,
  type CasaGarita,
  type Direccion,
  type EventoGarita,
} from "@/lib/garita/almacen";

/** Registrar una visita que llega sin pase (sin anuncio) y ver los registros recientes. */
export default function RegistrarGarita() {
  const { bd, guardiaId, enLinea, version, avisarCambio } = useGarita();
  const [casas, setCasas] = useState<CasaGarita[]>([]);
  const [recientes, setRecientes] = useState<EventoGarita[]>([]);
  const [casaId, setCasaId] = useState("");
  const [nombre, setNombre] = useState("");
  const [placa, setPlaca] = useState("");
  const [direccion, setDireccion] = useState<Direccion>("entrada");
  const [nota, setNota] = useState("");
  const [aviso, setAviso] = useState<{ tipo: "exito" | "peligro"; texto: string } | null>(null);

  useEffect(() => {
    void Promise.all([
      bd.directorio.orderBy("codigo").toArray(),
      bd.eventos.orderBy("ocurrido_en").reverse().limit(30).toArray(),
    ]).then(([lista, eventos]) => {
      setCasas(lista);
      setRecientes(eventos);
    });
  }, [bd, version]);

  async function registrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const casa = casas.find((c) => c.casa_id === casaId);
    if (!casa || !nombre.trim()) {
      setAviso({ tipo: "peligro", texto: "Elige la casa y escribe el nombre de la persona." });
      return;
    }
    const placaLimpia = placa.toUpperCase().replace(/[^A-Z0-9-]/g, "");
    await registrarEvento(bd, {
      guardiaId,
      direccion,
      casaId: casa.casa_id,
      codigoCasa: casa.codigo,
      descripcion: `Sin pase: ${nombre.trim()}`,
      nota: [
        `Visita sin anuncio: ${nombre.trim()}`,
        placaLimpia && `placa ${placaLimpia}`,
        nota.trim(),
      ]
        .filter(Boolean)
        .join(" · "),
      enLinea,
    });
    setAviso({
      tipo: "exito",
      texto:
        `${direccion === "entrada" ? "Entrada" : "Salida"} de ${nombre.trim()} registrada (casa ${casa.codigo}).` +
        (enLinea ? "" : " Se enviará al volver la conexión."),
    });
    setNombre("");
    setPlaca("");
    setNota("");
    avisarCambio();
  }

  return (
    <>
      <EncabezadoPagina
        tema="oscuro"
        titulo="Registrar visita"
        descripcion="Para quien llega sin pase. Confirma antes con la casa."
      />
      <form onSubmit={registrar} className="flex flex-col gap-4" noValidate>
        <CampoSeleccion
          tema="oscuro"
          etiqueta="Casa"
          value={casaId}
          onChange={(e) => setCasaId(e.target.value)}
        >
          <option value="">Elige la casa…</option>
          {casas.map((casa) => (
            <option key={casa.casa_id} value={casa.casa_id}>
              {casa.codigo}
              {casa.contacto_principal ? ` — ${casa.contacto_principal}` : ""}
            </option>
          ))}
        </CampoSeleccion>
        <Campo
          tema="oscuro"
          etiqueta="Nombre de la persona"
          autoComplete="off"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
        <Campo
          tema="oscuro"
          etiqueta="Placa (opcional)"
          autoComplete="off"
          autoCapitalize="characters"
          value={placa}
          onChange={(e) => setPlaca(e.target.value)}
        />
        <CampoSeleccion
          tema="oscuro"
          etiqueta="Registro"
          value={direccion}
          onChange={(e) => setDireccion(e.target.value as Direccion)}
        >
          <option value="entrada">Entrada</option>
          <option value="salida">Salida</option>
        </CampoSeleccion>
        <Campo
          tema="oscuro"
          etiqueta="Nota (opcional)"
          autoComplete="off"
          placeholder="Ej. Confirmó por teléfono doña Rosa"
          value={nota}
          onChange={(e) => setNota(e.target.value)}
        />
        {aviso && (
          <Aviso tipo={aviso.tipo} anunciar>
            {aviso.texto}
          </Aviso>
        )}
        <Boton type="submit" variante="acento" tamano="grande">
          Registrar
        </Boton>
      </form>

      <Tarjeta titulo="Registros recientes de este celular" tema="oscuro">
        <ul className="flex flex-col gap-2" aria-label="Registros recientes">
          {recientes.map((e) => (
            <li
              key={e.id}
              className="flex flex-wrap justify-between gap-2 border-b border-garita-borde pb-2 last:border-0"
            >
              <span>
                {e.direccion === "entrada" ? "Entrada" : "Salida"} · Casa {e.codigo_casa} ·{" "}
                {e.descripcion}
              </span>
              <span className="text-sm text-garita-texto-secundario">
                {formatearFechaHora(e.ocurrido_en)} ·{" "}
                {e.estado === "pendiente" ? "Pendiente de enviar" : "Enviado"}
              </span>
            </li>
          ))}
          {recientes.length === 0 && (
            <li className="text-garita-texto-secundario">Todavía no hay registros.</li>
          )}
        </ul>
      </Tarjeta>
    </>
  );
}
