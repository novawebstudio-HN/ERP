"use client";

import { useState, type FormEvent } from "react";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { CampoArchivo } from "@/componentes/ui/CampoArchivo";
import { cuentaBancariaDemo, residenteDemo } from "@/datos-demo";
import { unirClases } from "@/lib/clases";

type Metodo = "transferencia" | "efectivo_oficina";

const metodos: Array<{ valor: Metodo; titulo: string; descripcion: string }> = [
  {
    valor: "transferencia",
    titulo: "Transferencia",
    descripcion: "Paga desde tu banco y sube la foto del comprobante.",
  },
  {
    valor: "efectivo_oficina",
    titulo: "Efectivo en oficina",
    descripcion: "Paga en la oficina del patronato y recibe un recibo numerado.",
  },
];

export function FormularioComprobante() {
  const [metodo, setMetodo] = useState<Metodo>("transferencia");
  const [enviado, setEnviado] = useState(false);
  const [copiado, setCopiado] = useState(false);

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setEnviado(true);
  }

  async function copiarReferencia() {
    try {
      await navigator.clipboard.writeText(residenteDemo.referenciaSugerida);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <fieldset>
        <legend className="mb-2 text-lg font-semibold">¿Cómo vas a pagar?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {metodos.map((opcion) => (
            <label
              key={opcion.valor}
              className={unirClases(
                "flex min-h-11 cursor-pointer gap-3 rounded-xl border bg-superficie p-4",
                metodo === opcion.valor ? "border-primario ring-2 ring-primario" : "border-borde",
              )}
            >
              <input
                type="radio"
                name="metodo"
                value={opcion.valor}
                checked={metodo === opcion.valor}
                onChange={() => {
                  setMetodo(opcion.valor);
                  setEnviado(false);
                }}
                className="mt-1 size-5 accent-primario"
              />
              <span>
                <span className="block font-semibold">{opcion.titulo}</span>
                <span className="text-sm text-texto-secundario">{opcion.descripcion}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {metodo === "transferencia" ? (
        <>
          <div className="rounded-xl border border-borde bg-superficie p-4">
            <h3 className="font-semibold">Datos para transferir</h3>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-texto-secundario">Banco</dt>
              <dd>{cuentaBancariaDemo.banco}</dd>
              <dt className="text-texto-secundario">Titular</dt>
              <dd>{cuentaBancariaDemo.titular}</dd>
              <dt className="text-texto-secundario">Cuenta</dt>
              <dd className="font-mono">{cuentaBancariaDemo.numero}</dd>
              <dt className="text-texto-secundario">Tipo</dt>
              <dd>{cuentaBancariaDemo.tipo}</dd>
            </dl>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primario-suave p-3">
              <div>
                <p className="text-sm text-texto-secundario">
                  Escribe esta referencia en tu transferencia
                </p>
                <p className="font-mono text-lg font-semibold text-primario">
                  {residenteDemo.referenciaSugerida}
                </p>
              </div>
              <Boton variante="secundario" onClick={copiarReferencia}>
                {copiado ? "Copiada" : "Copiar"}
              </Boton>
            </div>
          </div>

          <form
            id="subir-comprobante"
            onSubmit={enviar}
            className="flex scroll-mt-4 flex-col gap-4 rounded-xl border border-borde bg-superficie p-4"
          >
            <h3 className="text-lg font-semibold">Subir comprobante</h3>
            <Campo
              etiqueta="Monto transferido (L)"
              name="monto"
              inputMode="decimal"
              defaultValue="300.00"
              required
            />
            <Campo
              etiqueta="Referencia"
              name="referencia"
              defaultValue={residenteDemo.referenciaSugerida}
              required
            />
            <Campo
              etiqueta="Fecha de la transferencia"
              name="fecha"
              type="date"
              defaultValue="2026-12-03"
              required
            />
            <CampoArchivo
              etiqueta="Foto del comprobante"
              name="comprobante"
              accept="image/*,application/pdf"
              textoBoton="Elegir foto o PDF"
              ayuda="Que se lean bien el monto, la fecha y la referencia."
            />
            <Boton type="submit" anchoCompleto tamano="grande">
              Enviar comprobante
            </Boton>
            {enviado && (
              <Aviso tipo="exito" titulo="Comprobante recibido (demostración)" anunciar>
                En la versión real quedaría <strong>En revisión</strong> hasta que la administración
                lo apruebe. En esta demostración no se envió nada.
              </Aviso>
            )}
          </form>
        </>
      ) : (
        <Aviso tipo="info" titulo="Pago en efectivo">
          Acércate a la oficina del patronato con el código de tu casa ({residenteDemo.casa}). La
          administración registra el pago al instante y te entrega un recibo numerado por WhatsApp o
          correo. El horario de atención está pendiente de definir.
        </Aviso>
      )}
    </div>
  );
}
