/** Íconos de línea simples (24×24). Siempre decorativos: el texto va al lado. */
const trazos = {
  inicio: "M3 11l9-7 9 7M5 9.5V20h5v-6h4v6h5V9.5",
  pagos: "M3 6h18v12H3zM3 10h18M7 15h3",
  visitas:
    "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5M19 8v6M16 11h6",
  escanear: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16",
  buscar: "M11 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM15.5 15.5L20 20",
  lista: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  registrar: "M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4",
  panel: "M4 20V11M10 20V5M16 20v-6M2.5 20h19",
  bandeja: "M3 13l2.5-8h13L21 13v6H3v-6zM3 13h5l1.5 3h5L16 13h5",
  salir: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  compartir:
    "M7 12a2.5 2.5 0 1 1 0-.01M17 6.5a2.5 2.5 0 1 1 0-.01M17 17.5a2.5 2.5 0 1 1 0-.01M9.2 10.8l5.6-3.1M9.2 13.2l5.6 3.1",
  verificado: "M5 12.5l4.5 4.5L19 7.5",
  alerta: "M12 4l9 16H3l9-16zM12 10v4M12 17h.01",
} as const;

export type NombreIcono = keyof typeof trazos;

export function Icono({
  nombre,
  className = "size-6",
}: {
  nombre: NombreIcono;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={trazos[nombre]} />
    </svg>
  );
}
