import Link from "next/link";
import { MenuLateral, type ElementoMenu } from "@/componentes/navegacion/Navegacion";
import { FranjaDemo } from "@/componentes/ui/FranjaDemo";
import { Logo } from "@/componentes/ui/Logo";

const opciones: ElementoMenu[] = [
  { href: "/demo/admin/", texto: "Panel", icono: "panel" },
  { href: "/demo/admin/transferencias/", texto: "Transferencias", icono: "bandeja" },
];

const proximamente = [
  "Casas y residentes",
  "Efectivo en oficina",
  "Descuentos",
  "Reportes",
  "Bitácora",
];

/** Administración: menú lateral en escritorio que se apila arriba en el celular. */
export default function DisenoAdmin({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <FranjaDemo />
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-4 lg:flex-row lg:gap-8 lg:py-8">
        <aside className="flex flex-col gap-4 lg:w-60 lg:shrink-0">
          <div className="flex flex-col gap-1">
            <Link href="/demo/" className="flex min-h-11 items-center">
              <Logo subtitulo="Administración" />
            </Link>
            <p className="text-sm text-texto-secundario">Admin Demo</p>
          </div>
          <MenuLateral elementos={opciones} />
          <div className="hidden lg:block">
            <p className="px-3 text-xs font-semibold tracking-[0.08em] text-texto-secundario uppercase">
              Próximamente
            </p>
            <ul className="mt-1 px-3 text-sm text-texto-secundario">
              {proximamente.map((nombre) => (
                <li key={nombre} className="py-1">
                  {nombre}
                </li>
              ))}
            </ul>
          </div>
        </aside>
        <main className="flex min-w-0 flex-1 flex-col gap-6">{children}</main>
      </div>
    </div>
  );
}
