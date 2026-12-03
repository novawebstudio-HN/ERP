"use client";

import { useCallback, useState, type FormEvent } from "react";
import { useGarita } from "@/componentes/garita/ContextoGarita";
import { EscanerQR, leerQRDeArchivo } from "@/componentes/garita/EscanerQR";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { CampoAreaTexto } from "@/componentes/ui/Campo";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";
import { unirClases } from "@/lib/clases";
import { formatearFechaHora } from "@/lib/formato";
import {
  registrarEvento,
  validarCodigo,
  type Direccion,
  type ResultadoValidacion,
} from "@/lib/garita/almacen";
import { describirPase, TEXTO_FIRMA_INVALIDA, type Pase } from "@/lib/garita/pase";

/** El QR puede traer el token solo o el enlace del pase (…/pase/#token). */
function extraerToken(texto: string): string {
  const limpio = texto.trim();
  const almohadilla = limpio.indexOf("#");
  return almohadilla >= 0 ? limpio.slice(almohadilla + 1) : limpio;
}

export default function EscanearGarita() {
  const { bd, guardiaId, enLinea, avisarCambio } = useGarita();
  const [direccion, setDireccion] = useState<Direccion>("entrada");
  const [resultado, setResultado] = useState<ResultadoValidacion | null>(null);
  const [manual, setManual] = useState("");
  const [registrado, setRegistrado] = useState<string | null>(null);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);

  const validar = useCallback(
    async (texto: string) => {
      setRegistrado(null);
      setErrorFoto(null);
      setResultado(await validarCodigo(bd, extraerToken(texto), new Date(), direccion));
    },
    [bd, direccion],
  );

  async function validarManual(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (manual.trim()) await validar(manual);
  }

  async function validarFoto(archivo: File | undefined) {
    if (!archivo) return;
    const texto = await leerQRDeArchivo(archivo).catch(() => null);
    if (!texto) {
      setResultado(null);
      setErrorFoto("No se encontró un código QR en la foto. Intenta con otra más clara.");
      return;
    }
    await validar(texto);
  }

  async function registrar(pase: Pase) {
    await registrarEvento(bd, {
      guardiaId,
      direccion,
      casaId: pase.casaId,
      codigoCasa: pase.codigoCasa,
      descripcion: describirPase(pase),
      paseId: pase.jti,
      usoUnico: pase.usoUnico,
      enLinea,
    });
    setResultado(null);
    setManual("");
    setRegistrado(
      `${direccion === "entrada" ? "Entrada" : "Salida"} registrada: casa ${pase.codigoCasa}.` +
        (enLinea ? "" : " Se enviará al volver la conexión."),
    );
    avisarCambio();
  }

  return (
    <>
      <EncabezadoPagina
        tema="oscuro"
        titulo="Escanear pase"
        descripcion="La firma del pase se revisa en este celular: funciona también sin internet."
      />

      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="sr-only">Tipo de registro</legend>
        {(["entrada", "salida"] as const).map((opcion) => (
          <label
            key={opcion}
            className={unirClases(
              "flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-lg border text-lg font-semibold",
              direccion === opcion
                ? "border-garita-acento bg-garita-acento text-garita"
                : "border-garita-borde bg-garita-superficie",
            )}
          >
            <input
              type="radio"
              name="direccion"
              value={opcion}
              checked={direccion === opcion}
              onChange={() => {
                setDireccion(opcion);
                setResultado(null);
              }}
              className="sr-only"
            />
            {opcion === "entrada" ? "Entrada" : "Salida"}
          </label>
        ))}
      </fieldset>

      {registrado && (
        <Aviso tipo="exito" anunciar>
          {registrado}
        </Aviso>
      )}

      {resultado ? (
        <ResultadoPase
          resultado={resultado}
          direccion={direccion}
          alRegistrar={(pase) => void registrar(pase)}
          alCancelar={() => setResultado(null)}
        />
      ) : (
        <>
          <EscanerQR alLeer={(texto) => void validar(texto)} />
          <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-garita-borde bg-garita-superficie px-4 font-semibold">
            Leer desde una foto
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => void validarFoto(e.target.files?.[0])}
            />
          </label>
          {errorFoto && (
            <Aviso tipo="alerta" anunciar>
              {errorFoto}
            </Aviso>
          )}
          <details className="rounded-xl border border-garita-borde bg-garita-superficie p-4">
            <summary className="min-h-11 cursor-pointer content-center font-semibold">
              Escribir o pegar el código
            </summary>
            <form onSubmit={validarManual} className="mt-3 flex flex-col gap-3">
              <CampoAreaTexto
                tema="oscuro"
                etiqueta="Código del pase"
                ayuda="Si el QR no se puede leer, pega aquí el enlace o el código que recibió la visita."
                value={manual}
                onChange={(e) => setManual(e.target.value)}
              />
              <Boton type="submit" variante="acento">
                Validar código
              </Boton>
            </form>
          </details>
        </>
      )}
    </>
  );
}

function ResultadoPase({
  resultado,
  direccion,
  alRegistrar,
  alCancelar,
}: {
  resultado: ResultadoValidacion;
  direccion: Direccion;
  alRegistrar: (pase: Pase) => void;
  alCancelar: () => void;
}) {
  const puedePasar = resultado.tipo === "pase" && resultado.decision.puedePasar;
  const motivo =
    resultado.tipo === "firma"
      ? TEXTO_FIRMA_INVALIDA[resultado.firma.motivo]
      : resultado.decision.puedePasar
        ? null
        : resultado.decision.texto;

  return (
    <section
      aria-label="Resultado del pase"
      className={unirClases(
        "flex flex-col gap-4 rounded-xl border-4 p-5",
        puedePasar
          ? "border-exito-texto bg-exito-fondo text-exito-texto"
          : "border-peligro bg-peligro-fondo text-peligro-texto",
      )}
    >
      <p role="alert" className="font-titulo text-3xl font-bold">
        {puedePasar ? (direccion === "entrada" ? "Puede pasar" : "Puede salir") : "No pasar"}
      </p>
      {motivo && <p className="text-lg font-semibold">{motivo}</p>}
      {resultado.tipo === "pase" && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-lg">
          <dt className="font-semibold">Casa</dt>
          <dd>{resultado.pase.codigoCasa}</dd>
          <dt className="font-semibold">Pase</dt>
          <dd>
            {describirPase(resultado.pase)}
            {resultado.pase.usoUnico ? " (un solo uso)" : ""}
          </dd>
          {resultado.pase.placa && (
            <>
              <dt className="font-semibold">Placa</dt>
              <dd>{resultado.pase.placa}</dd>
            </>
          )}
          <dt className="font-semibold">Vale</dt>
          <dd>
            {formatearFechaHora(resultado.pase.validoDesde)} a{" "}
            {formatearFechaHora(resultado.pase.validoHasta)}
          </dd>
        </dl>
      )}
      <div className="flex flex-wrap gap-3">
        {resultado.tipo === "pase" && resultado.decision.puedePasar && (
          <Boton tamano="grande" onClick={() => alRegistrar(resultado.pase)}>
            Registrar {direccion === "entrada" ? "entrada" : "salida"}
          </Boton>
        )}
        <Boton tamano="grande" variante="secundario" onClick={alCancelar}>
          {puedePasar ? "Cancelar" : "Escanear otro"}
        </Boton>
      </div>
    </section>
  );
}
