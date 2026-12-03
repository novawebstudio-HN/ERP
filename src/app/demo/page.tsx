import Link from "next/link";
import { IndicadorConexion } from "@/componentes/IndicadorConexion";
import { FranjaDemo } from "@/componentes/ui/FranjaDemo";
import { Icono, type NombreIcono } from "@/componentes/ui/Icono";

const vistas: Array<{ href: string; titulo: string; descripcion: string; icono: NombreIcono }> = [
  {
    href: "/demo/residente/",
    titulo: "Residente",
    descripcion: "Estado de cuenta, pagos y pases de visita.",
    icono: "inicio",
  },
  {
    href: "/demo/garita/",
    titulo: "Garita",
    descripcion: "Escanear pases, buscar casas y registrar visitas.",
    icono: "escanear",
  },
  {
    href: "/demo/admin/",
    titulo: "Administración",
    descripcion: "Indicadores, estado por casa y transferencias.",
    icono: "panel",
  },
];

/** Mientras no hay inicio de sesión, la portada deja elegir qué vista ver. */
export default function PortadaDemo() {
  return (
    <>
      <FranjaDemo />
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 py-10">
        <header className="flex flex-col gap-3">
          <p className="text-sm font-medium tracking-wide text-texto-secundario uppercase">
            Colonia Las Colinas · San Pedro Sula
          </p>
          <h1 className="text-3xl font-bold text-primario">Las Colinas</h1>
          <p className="text-lg text-texto-secundario">Sistema Integral de Gestión Residencial</p>
        </header>

        <IndicadorConexion />

        <section aria-labelledby="titulo-vistas" className="flex flex-col gap-3">
          <h2 id="titulo-vistas" className="text-xl font-semibold">
            Ver como
          </h2>
          <ul className="flex flex-col gap-3">
            {vistas.map((vista) => (
              <li key={vista.href}>
                <Link
                  href={vista.href}
                  className="flex min-h-20 items-center gap-4 rounded-2xl border border-borde bg-superficie p-4 hover:border-primario"
                >
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primario-suave text-primario">
                    <Icono nombre={vista.icono} className="size-7" />
                  </span>
                  <span>
                    <span className="block text-lg font-semibold">{vista.titulo}</span>
                    <span className="text-texto-secundario">{vista.descripcion}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <p className="text-sm text-texto-secundario">
          Estas pantallas usan datos ficticios. Para usar la app real, entra con tu cuenta desde la
          página principal.
        </p>
      </main>
    </>
  );
}
