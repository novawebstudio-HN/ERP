import Link from "next/link";
import { NavegacionInferior, type ElementoMenu } from "@/componentes/navegacion/Navegacion";
import { FranjaDemo } from "@/componentes/ui/FranjaDemo";
import { residenteDemo } from "@/datos-demo";

const secciones: ElementoMenu[] = [
  { href: "/demo/residente/", texto: "Inicio", icono: "inicio" },
  { href: "/demo/residente/pagos/", texto: "Pagos", icono: "pagos" },
  { href: "/demo/residente/visitas/", texto: "Visitas", icono: "visitas" },
];

export default function DisenoResidente({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh pb-24">
      <FranjaDemo />
      <div className="border-b border-borde bg-superficie">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-2">
          <Link
            href="/demo/"
            className="flex min-h-11 items-center font-titulo text-lg font-bold text-primario"
          >
            Las Colinas
          </Link>
          <p className="text-sm text-texto-secundario">
            Casa <strong className="text-base text-texto">{residenteDemo.casa}</strong>
          </p>
        </div>
      </div>
      <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6">{children}</main>
      <NavegacionInferior elementos={secciones} />
    </div>
  );
}
