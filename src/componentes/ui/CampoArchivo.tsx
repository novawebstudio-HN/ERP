"use client";

import { useId, useState, type InputHTMLAttributes } from "react";
import { unirClases } from "@/lib/clases";

type PropsCampoArchivo = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  etiqueta: string;
  ayuda?: string;
  textoBoton?: string;
};

/**
 * Selector de archivo con textos en español. El control nativo dice "Choose
 * File" según el idioma del navegador, así que se oculta visualmente y se usa
 * una etiqueta con aspecto de botón. Sigue siendo un <input type="file"> real,
 * accesible con teclado y lector de pantalla.
 */
export function CampoArchivo({
  etiqueta,
  ayuda,
  textoBoton = "Elegir archivo",
  onChange,
  ...resto
}: PropsCampoArchivo) {
  const id = useId();
  const [nombreArchivo, setNombreArchivo] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-etiqueta`} className="font-medium">
        {etiqueta}
      </span>
      <div
        className={unirClases(
          "flex min-h-11 flex-wrap items-center gap-3 rounded-xl border border-borde bg-superficie px-3 py-2",
          "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primario",
        )}
      >
        <input
          id={id}
          type="file"
          className="sr-only"
          aria-labelledby={`${id}-etiqueta`}
          aria-describedby={ayuda ? `${id}-ayuda` : undefined}
          onChange={(evento) => {
            setNombreArchivo(evento.target.files?.[0]?.name ?? null);
            onChange?.(evento);
          }}
          {...resto}
        />
        <label
          htmlFor={id}
          className="inline-flex min-h-9 cursor-pointer items-center rounded-lg bg-primario-suave px-3 font-semibold text-primario"
        >
          {textoBoton}
        </label>
        <span className="min-w-0 truncate text-sm text-texto-secundario">
          {nombreArchivo ?? "Ningún archivo elegido"}
        </span>
      </div>
      {ayuda && (
        <p id={`${id}-ayuda`} className="text-sm text-texto-secundario">
          {ayuda}
        </p>
      )}
    </div>
  );
}
