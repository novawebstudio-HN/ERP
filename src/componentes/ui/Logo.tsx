import { unirClases } from "@/lib/clases";

/**
 * Marca de Las Colinas: el techo de una casa sobre dos curvas de nivel (las
 * colinas). El mismo dibujo genera los íconos de la PWA (scripts/generar-iconos.mjs).
 */
export function Marca({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={unirClases("shrink-0", className)}>
      <rect width="48" height="48" rx="11" fill="#1f6b4f" />
      <path
        d="M14 20.5 24 11.5l10 9"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 31c4.5-5 9.5-7.5 14.5-7.5S34 26 38.5 31"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M5.5 37.5c5.5-4.5 11.8-6.8 18.5-6.8s13 2.3 18.5 6.8"
        fill="none"
        stroke="#8cc7aa"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Logo completo: marca + nombre. `tema="oscuro"` para la garita. */
export function Logo({
  subtitulo = "Colonia residencial",
  tema = "claro",
  className,
}: {
  subtitulo?: string | null;
  tema?: "claro" | "oscuro";
  className?: string;
}) {
  const oscuro = tema === "oscuro";
  return (
    <span className={unirClases("inline-flex items-center gap-2.5", className)}>
      <Marca />
      <span className="flex flex-col leading-tight">
        <span
          className={unirClases(
            "text-[1.05rem] font-semibold tracking-tight",
            oscuro ? "text-garita-texto" : "text-texto",
          )}
        >
          Las Colinas
        </span>
        {subtitulo && (
          <span
            className={unirClases(
              "text-[0.68rem] font-medium tracking-[0.12em] uppercase",
              oscuro ? "text-garita-texto-secundario" : "text-texto-secundario",
            )}
          >
            {subtitulo}
          </span>
        )}
      </span>
    </span>
  );
}
