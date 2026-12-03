import type { Metadata } from "next";
import Link from "next/link";
import { EnlaceBoton } from "@/componentes/ui/Boton";
import { Icono, type NombreIcono } from "@/componentes/ui/Icono";
import { Insignia } from "@/componentes/ui/Insignia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { cargosMesDemo, pasesActivosDemo, residenteDemo } from "@/datos-demo";
import { formatearFecha, formatearLempiras, formatearPeriodo } from "@/lib/formato";

export const metadata: Metadata = { title: "Inicio" };

const accesosRapidos: Array<{ href: string; texto: string; icono: NombreIcono }> = [
  { href: "/demo/residente/pagos/#subir-comprobante", texto: "Subir comprobante", icono: "pagos" },
  { href: "/demo/residente/visitas/", texto: "Crear pase de visita", icono: "visitas" },
  { href: "/demo/residente/pagos/#historial", texto: "Historial de pagos", icono: "lista" },
  { href: "/demo/residente/visitas/#pases-activos", texto: "Mis pases activos", icono: "escanear" },
];

export default function InicioResidente() {
  const tren = cargosMesDemo.find((cargo) => cargo.concepto === "Tren de aseo");
  const pendiente = cargosMesDemo
    .filter((cargo) => cargo.estado === "pendiente")
    .reduce((total, cargo) => total + cargo.montoCentavos, 0);
  const enRevision = cargosMesDemo
    .filter((cargo) => cargo.estado === "en_revision")
    .reduce((total, cargo) => total + cargo.montoCentavos, 0);

  return (
    <>
      <div>
        <p className="text-sm text-texto-secundario">Residente</p>
        <h1 className="text-2xl font-semibold">{residenteDemo.nombre}</h1>
      </div>

      {tren && (
        <section aria-labelledby="titulo-tren" className="rounded-xl bg-primario p-5 text-white">
          <p className="text-sm font-medium text-white/85">{formatearPeriodo(tren.periodo)}</p>
          <h2 id="titulo-tren" className="mt-1 text-xl font-semibold">
            Tren de aseo
          </h2>
          <p className="mt-3 text-3xl font-semibold">{formatearLempiras(tren.montoCentavos)}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Insignia estado={tren.estado === "pendiente" ? "pendiente" : "en_revision"} />
            <span className="text-sm text-white/85">Vence el {formatearFecha(tren.vence)}</span>
          </div>
          <p className="mt-3 text-sm text-white/85">
            Tu comprobante ya llegó. La administración lo está revisando.
          </p>
        </section>
      )}

      <Tarjeta titulo="Tu saldo" descripcion={`Casa ${residenteDemo.casa}`}>
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-borde p-3">
            <dt className="text-sm text-texto-secundario">Por pagar</dt>
            <dd className="mt-0.5 text-xl font-semibold text-alerta-texto">
              {formatearLempiras(pendiente)}
            </dd>
          </div>
          <div className="rounded-lg border border-borde p-3">
            <dt className="text-sm text-texto-secundario">En revisión</dt>
            <dd className="mt-0.5 text-xl font-semibold text-info-texto">
              {formatearLempiras(enRevision)}
            </dd>
          </div>
        </dl>
        <ul className="mt-4 divide-y divide-borde">
          {cargosMesDemo.map((cargo) => (
            <li key={cargo.concepto} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{cargo.concepto}</p>
                <p className="text-sm text-texto-secundario">
                  {formatearLempiras(cargo.montoCentavos)} · vence {formatearFecha(cargo.vence)}
                </p>
              </div>
              <Insignia estado={cargo.estado === "pendiente" ? "pendiente" : "en_revision"} />
            </li>
          ))}
        </ul>
        <EnlaceBoton href="/demo/residente/pagos/" anchoCompleto className="mt-2">
          Pagar ahora
        </EnlaceBoton>
      </Tarjeta>

      <section aria-labelledby="titulo-accesos">
        <h2 id="titulo-accesos" className="mb-3 text-lg font-semibold">
          Accesos rápidos
        </h2>
        <ul className="grid grid-cols-2 gap-3">
          {accesosRapidos.map((acceso) => (
            <li key={acceso.href}>
              <Link
                href={acceso.href}
                className="flex min-h-24 flex-col justify-between gap-2 rounded-xl border border-borde bg-superficie p-4 font-medium hover:border-primario"
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-primario-suave text-primario">
                  <Icono nombre={acceso.icono} />
                </span>
                {acceso.texto}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-sm text-texto-secundario">
        Tienes {pasesActivosDemo.length} pases de visita activos.
      </p>
    </>
  );
}
