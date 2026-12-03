import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import { unirClases } from "@/lib/clases";

export type VarianteBoton =
  | "primario"
  | "secundario"
  | "peligro"
  | "fantasma"
  // Variantes para el tema oscuro de la garita.
  | "acento"
  | "oscuro";
export type TamanoBoton = "normal" | "grande";

const clasesVariante: Record<VarianteBoton, string> = {
  primario: "bg-primario text-white hover:bg-primario-oscuro",
  secundario: "border border-borde bg-superficie text-texto hover:bg-primario-suave",
  peligro: "bg-peligro text-white hover:bg-peligro-oscuro",
  fantasma: "text-primario hover:bg-primario-suave",
  acento: "bg-garita-acento text-garita hover:brightness-110",
  oscuro:
    "border border-garita-borde bg-garita-superficie text-garita-texto hover:border-garita-acento",
};

const clasesTamano: Record<TamanoBoton, string> = {
  // 44 px como mínimo para que se pueda tocar con el dedo.
  normal: "min-h-11 px-4 text-base",
  grande: "min-h-14 px-6 text-lg",
};

interface OpcionesEstilo {
  variante?: VarianteBoton;
  tamano?: TamanoBoton;
  anchoCompleto?: boolean;
  className?: string;
}

export function clasesBoton({
  variante = "primario",
  tamano = "normal",
  anchoCompleto = false,
  className,
}: OpcionesEstilo): string {
  return unirClases(
    "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors",
    "disabled:cursor-not-allowed disabled:border-transparent disabled:bg-borde disabled:text-texto-secundario disabled:hover:bg-borde",
    clasesVariante[variante],
    clasesTamano[tamano],
    anchoCompleto && "w-full",
    className,
  );
}

type PropsBoton = ButtonHTMLAttributes<HTMLButtonElement> & OpcionesEstilo;

/** Botón real (<button>), por defecto de tipo "button" para no enviar formularios sin querer. */
export function Boton({
  variante,
  tamano,
  anchoCompleto,
  className,
  type = "button",
  ...resto
}: PropsBoton) {
  return (
    <button
      type={type}
      className={clasesBoton({ variante, tamano, anchoCompleto, className })}
      {...resto}
    />
  );
}

type PropsEnlaceBoton = ComponentProps<typeof Link> & OpcionesEstilo;

/** Enlace con aspecto de botón, para navegar entre pantallas. */
export function EnlaceBoton({
  variante,
  tamano,
  anchoCompleto,
  className,
  ...resto
}: PropsEnlaceBoton) {
  return (
    <Link className={clasesBoton({ variante, tamano, anchoCompleto, className })} {...resto} />
  );
}
