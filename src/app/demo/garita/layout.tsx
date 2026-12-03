import Link from "next/link";
import { IndicadorConexion } from "@/componentes/IndicadorConexion";
import { NavegacionGarita, type ElementoMenu } from "@/componentes/navegacion/Navegacion";
import { FranjaDemo } from "@/componentes/ui/FranjaDemo";

const funciones: ElementoMenu[] = [
  { href: "/demo/garita/", texto: "Escanear", icono: "escanear" },
  { href: "/demo/garita/buscar/", texto: "Buscar", icono: "buscar" },
  { href: "/demo/garita/esperados/", texto: "Esperados", icono: "lista" },
  { href: "/demo/garita/registrar/", texto: "Sin anuncio", icono: "registrar" },
];

/** Garita: tema oscuro, botones grandes y el estado de conexión siempre a la vista. */
export default function DisenoGarita({ children }: { children: React.ReactNode }) {
  return (
    <div className="tema-garita min-h-dvh bg-garita text-garita-texto">
      <FranjaDemo />
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/demo/"
              className="flex min-h-11 items-center font-titulo text-xl font-bold"
            >
              Garita principal
            </Link>
            <p className="text-sm text-garita-texto-secundario">Turno de demostración</p>
          </div>
          <IndicadorConexion />
        </div>
        <NavegacionGarita elementos={funciones} />
        <main className="flex flex-col gap-4 pb-8">{children}</main>
      </div>
    </div>
  );
}
