"use client";

import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { unirClases } from "@/lib/clases";

type Tema = "claro" | "oscuro";

interface PropsComunes {
  etiqueta: string;
  ayuda?: string;
  error?: string;
  tema?: Tema;
}

const clasesControl = (tema: Tema, conError: boolean) =>
  unirClases(
    "block min-h-11 w-full rounded-xl border px-3 py-2 text-base",
    tema === "oscuro"
      ? "border-garita-borde bg-garita text-garita-texto placeholder:text-garita-texto-secundario"
      : "border-borde bg-superficie text-texto placeholder:text-texto-secundario",
    conError && "border-peligro",
  );

function Envoltorio({
  id,
  etiqueta,
  ayuda,
  error,
  tema = "claro",
  children,
}: PropsComunes & { id: string; children: ReactNode }) {
  const secundario = tema === "oscuro" ? "text-garita-texto-secundario" : "text-texto-secundario";
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-medium">
        {etiqueta}
      </label>
      {children}
      {ayuda && !error && (
        <p id={`${id}-ayuda`} className={unirClases("text-sm", secundario)}>
          {ayuda}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-peligro-texto">
          {error}
        </p>
      )}
    </div>
  );
}

function describidoPor(id: string, ayuda?: string, error?: string) {
  if (error) return `${id}-error`;
  if (ayuda) return `${id}-ayuda`;
  return undefined;
}

/** Campo de texto con su <label> real. */
export function Campo({
  etiqueta,
  ayuda,
  error,
  tema = "claro",
  className,
  ...resto
}: PropsComunes & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Envoltorio id={id} etiqueta={etiqueta} ayuda={ayuda} error={error} tema={tema}>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describidoPor(id, ayuda, error)}
        className={unirClases(clasesControl(tema, !!error), className)}
        {...resto}
      />
    </Envoltorio>
  );
}

/** Lista de opciones con su <label> real. */
export function CampoSeleccion({
  etiqueta,
  ayuda,
  error,
  tema = "claro",
  className,
  children,
  ...resto
}: PropsComunes & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Envoltorio id={id} etiqueta={etiqueta} ayuda={ayuda} error={error} tema={tema}>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describidoPor(id, ayuda, error)}
        className={unirClases(clasesControl(tema, !!error), className)}
        {...resto}
      >
        {children}
      </select>
    </Envoltorio>
  );
}

/** Texto largo (por ejemplo, el motivo de un rechazo) con su <label> real. */
export function CampoAreaTexto({
  etiqueta,
  ayuda,
  error,
  tema = "claro",
  className,
  ...resto
}: PropsComunes & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Envoltorio id={id} etiqueta={etiqueta} ayuda={ayuda} error={error} tema={tema}>
      <textarea
        id={id}
        rows={3}
        aria-invalid={error ? true : undefined}
        aria-describedby={describidoPor(id, ayuda, error)}
        className={unirClases(clasesControl(tema, !!error), className)}
        {...resto}
      />
    </Envoltorio>
  );
}
