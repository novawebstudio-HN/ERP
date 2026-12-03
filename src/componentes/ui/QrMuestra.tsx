/**
 * Dibujo de un código QR de MUESTRA (no se puede escanear).
 * Sirve solo para el diseño; el QR real, firmado con Ed25519, llega en el H5.
 * El patrón sale de un texto semilla para que cada pase se vea distinto.
 */
const MODULOS = 25;

function generadorPseudoaleatorio(semilla: string) {
  let estado = 2166136261;
  for (const caracter of semilla) {
    estado ^= caracter.charCodeAt(0);
    estado = Math.imul(estado, 16777619);
  }
  return () => {
    estado ^= estado << 13;
    estado ^= estado >>> 17;
    estado ^= estado << 5;
    return ((estado >>> 0) % 1000) / 1000;
  };
}

function esZonaDeEsquina(fila: number, columna: number) {
  const enBorde = (n: number) => n < 8 || n >= MODULOS - 8;
  return (
    (fila < 8 && columna < 8) ||
    (fila < 8 && columna >= MODULOS - 8) ||
    (fila >= MODULOS - 8 && columna < 8 && enBorde(fila))
  );
}

function Esquina({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x} y={y} width={7} height={7} fill="currentColor" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="#ffffff" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="currentColor" />
    </g>
  );
}

export function QrMuestra({ semilla, tamano = 200 }: { semilla: string; tamano?: number }) {
  const azar = generadorPseudoaleatorio(semilla);
  const cuadros: Array<{ fila: number; columna: number }> = [];
  for (let fila = 0; fila < MODULOS; fila++) {
    for (let columna = 0; columna < MODULOS; columna++) {
      if (!esZonaDeEsquina(fila, columna) && azar() > 0.52) cuadros.push({ fila, columna });
    }
  }

  return (
    <svg
      role="img"
      aria-label="Código QR de muestra (no válido, solo para el diseño)"
      viewBox={`-2 -2 ${MODULOS + 4} ${MODULOS + 4}`}
      width={tamano}
      height={tamano}
      className="rounded-lg bg-white text-texto"
      shapeRendering="crispEdges"
    >
      <rect x={-2} y={-2} width={MODULOS + 4} height={MODULOS + 4} fill="#ffffff" />
      {cuadros.map(({ fila, columna }) => (
        <rect
          key={`${fila}-${columna}`}
          x={columna}
          y={fila}
          width={1}
          height={1}
          fill="currentColor"
        />
      ))}
      <Esquina x={0} y={0} />
      <Esquina x={MODULOS - 7} y={0} />
      <Esquina x={0} y={MODULOS - 7} />
    </svg>
  );
}
