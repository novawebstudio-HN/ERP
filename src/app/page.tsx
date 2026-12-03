import { IndicadorConexion } from "@/componentes/IndicadorConexion";

export default function Inicio() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-medium tracking-wide text-texto-secundario uppercase">
          Colonia Las Colinas · San Pedro Sula
        </p>
        <h1 className="text-3xl font-bold text-primario">Las Colinas</h1>
        <p className="text-lg text-texto-secundario">Sistema Integral de Gestión Residencial</p>
      </header>

      <IndicadorConexion />

      <section className="rounded-2xl border border-borde bg-superficie p-5">
        <h2 className="text-xl font-semibold">En construcción</h2>
        <p className="mt-2 text-texto-secundario">
          Esta es la base del proyecto. Aquí van a estar el estado de cuenta, los pagos, los pases
          QR para visitas y la garita.
        </p>
      </section>
    </main>
  );
}
