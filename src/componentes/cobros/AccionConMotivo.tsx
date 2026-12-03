"use client";

import { useState, type FormEvent } from "react";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton, type VarianteBoton } from "@/componentes/ui/Boton";
import { CampoAreaTexto } from "@/componentes/ui/Campo";

/**
 * Botón para una acción que exige motivo (rechazar, anular). Al tocarlo se
 * abre el campo del motivo y un botón para confirmar. Nada se borra: el motivo
 * queda guardado y en la bitácora.
 */
export function AccionConMotivo({
  texto,
  etiquetaAccesible,
  textoConfirmar,
  etiquetaMotivo = "Motivo",
  ayuda,
  variante = "secundario",
  alConfirmar,
}: {
  texto: string;
  etiquetaAccesible?: string;
  textoConfirmar: string;
  etiquetaMotivo?: string;
  ayuda?: string;
  variante?: VarianteBoton;
  /** Devuelve un mensaje de error, o null si salió bien. */
  alConfirmar: (motivo: string) => Promise<string | null>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function confirmar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!motivo.trim()) {
      setError("Escribe el motivo.");
      return;
    }
    setEnviando(true);
    const problema = await alConfirmar(motivo.trim());
    setEnviando(false);
    setError(problema);
    if (!problema) {
      setAbierto(false);
      setMotivo("");
    }
  }

  if (!abierto) {
    return (
      <Boton variante={variante} aria-label={etiquetaAccesible} onClick={() => setAbierto(true)}>
        {texto}
      </Boton>
    );
  }

  return (
    <form onSubmit={confirmar} className="flex w-full flex-col gap-3" noValidate>
      <CampoAreaTexto
        etiqueta={etiquetaMotivo}
        ayuda={ayuda}
        value={motivo}
        autoFocus
        onChange={(e) => setMotivo(e.target.value)}
      />
      {error && (
        <Aviso tipo="peligro" anunciar>
          {error}
        </Aviso>
      )}
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" variante="peligro" disabled={enviando}>
          {enviando ? "Guardando…" : textoConfirmar}
        </Boton>
        <Boton
          variante="fantasma"
          onClick={() => {
            setAbierto(false);
            setError(null);
          }}
        >
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
