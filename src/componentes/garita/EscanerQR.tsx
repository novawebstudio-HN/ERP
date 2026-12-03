"use client";

import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";

/** Lee un QR de una imagen ya dibujada en el lienzo. */
function leerDelLienzo(lienzo: HTMLCanvasElement): string | null {
  const contexto = lienzo.getContext("2d", { willReadFrequently: true });
  if (!contexto || lienzo.width === 0) return null;
  const imagen = contexto.getImageData(0, 0, lienzo.width, lienzo.height);
  return jsQR(imagen.data, imagen.width, imagen.height)?.data ?? null;
}

/** Lee el QR de una foto (por si la cámara en vivo no está disponible). */
export async function leerQRDeArchivo(archivo: File): Promise<string | null> {
  const mapa = await createImageBitmap(archivo);
  const escala = Math.min(1, 1200 / Math.max(mapa.width, mapa.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(mapa.width * escala);
  lienzo.height = Math.round(mapa.height * escala);
  lienzo.getContext("2d")?.drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
  return leerDelLienzo(lienzo);
}

/**
 * Escáner con la cámara trasera. Funciona sin internet: la lectura del QR
 * (jsQR) corre dentro del celular. Al leer un código llama a alLeer y se detiene.
 */
export function EscanerQR({ alLeer }: { alLeer: (texto: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const flujo = useRef<MediaStream | null>(null);
  const [activa, setActiva] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const detener = useCallback(() => {
    flujo.current?.getTracks().forEach((pista) => pista.stop());
    flujo.current = null;
    setActiva(false);
  }, []);

  useEffect(() => detener, [detener]);

  useEffect(() => {
    if (!activa) return;
    let continuar = true;
    let temporizador = 0;
    const revisar = () => {
      if (!continuar) return;
      const v = video.current;
      const l = lienzo.current;
      if (v && l && v.readyState >= v.HAVE_ENOUGH_DATA) {
        const escala = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight));
        l.width = Math.round(v.videoWidth * escala);
        l.height = Math.round(v.videoHeight * escala);
        l.getContext("2d", { willReadFrequently: true })?.drawImage(v, 0, 0, l.width, l.height);
        const texto = leerDelLienzo(l);
        if (texto) {
          if (navigator.vibrate) navigator.vibrate(120);
          detener();
          alLeer(texto);
          return;
        }
      }
      temporizador = window.setTimeout(revisar, 200);
    };
    revisar();
    return () => {
      continuar = false;
      window.clearTimeout(temporizador);
    };
  }, [activa, alLeer, detener]);

  async function abrir() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Este navegador no permite usar la cámara. Usa «Leer desde una foto».");
      return;
    }
    try {
      const nuevo = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      flujo.current = nuevo;
      if (video.current) {
        video.current.srcObject = nuevo;
        await video.current.play();
      }
      setActiva(true);
    } catch {
      setError(
        "No se pudo abrir la cámara. Revisa que la app tenga permiso de usar la cámara, o usa «Leer desde una foto».",
      );
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        className={
          activa
            ? "relative overflow-hidden rounded-xl border-2 border-garita-acento bg-black"
            : "hidden"
        }
      >
        <video
          ref={video}
          className="aspect-square w-full object-cover"
          playsInline
          muted
          aria-label="Vista de la cámara"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[15%] rounded-lg border-4 border-garita-acento/80"
        />
      </div>
      <canvas ref={lienzo} className="hidden" />
      {activa ? (
        <Boton variante="oscuro" tamano="grande" anchoCompleto onClick={detener}>
          Cerrar cámara
        </Boton>
      ) : (
        <Boton variante="acento" tamano="grande" anchoCompleto onClick={() => void abrir()}>
          Abrir cámara y escanear
        </Boton>
      )}
      {error && (
        <Aviso tipo="alerta" anunciar>
          {error}
        </Aviso>
      )}
    </div>
  );
}
