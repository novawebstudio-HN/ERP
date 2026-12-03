"use client";

import { useEffect, useState } from "react";

/**
 * La hora actual, que se actualiza sola cada `intervaloMs` (un minuto por
 * defecto). Sirve para decidir en pantalla si algo ya venció sin leer el reloj
 * durante el render.
 */
export function useAhora(intervaloMs = 60_000): number {
  const [ahora, setAhora] = useState(() => new Date().getTime());
  useEffect(() => {
    const intervalo = window.setInterval(() => setAhora(new Date().getTime()), intervaloMs);
    return () => window.clearInterval(intervalo);
  }, [intervaloMs]);
  return ahora;
}
