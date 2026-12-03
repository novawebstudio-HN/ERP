import Link from "next/link";
import { IndicadorConexion } from "@/componentes/IndicadorConexion";
import { FranjaDemo } from "@/componentes/ui/FranjaDemo";
import { Logo } from "@/componentes/ui/Logo";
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
        <div className="flex items-center justify-between gap-3">
          <Logo subtitulo="San Pedro Sula" />
          <IndicadorConexion />
        </div>
        <header className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold">Demostración</h1>
          <p className="text-texto-secundario">
            Recorre la app como residente, guardia o administración, con datos ficticios.
          </p>
        </header>

        <section aria-labelledby="titulo-vistas" className="flex flex-col gap-3">
          <h2 id="titulo-vistas" className="text-lg font-semibold">
            Ver como
          </h2>
          <ul className="flex flex-col gap-3">
            {vistas.map((vista) => (
              <li key={vista.href}>
                <Link
                  href={vista.href}
                  className="group flex min-h-20 items-center gap-4 rounded-xl border border-borde bg-superficie p-4 transition-colors hover:border-primario"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primario-suave text-primario">
                    <Icono nombre={vista.icono} className="size-6" />
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold">{vista.titulo}</span>
                    <span className="text-sm text-texto-secundario">{vista.descripcion}</span>
                  </span>
                  <Icono
                    nombre="siguiente"
                    className="size-5 text-texto-secundario transition-transform group-hover:translate-x-0.5"
                  />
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
