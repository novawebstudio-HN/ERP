"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** Imagen PNG (data URL) del código QR. */
export function imagenQR(texto: string, ancho = 360): Promise<string> {
  return QRCode.toDataURL(texto, { errorCorrectionLevel: "M", margin: 2, width: ancho });
}

/** Muestra un código QR. Se genera en el celular, sin internet. */
export function CodigoQR({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const [imagen, setImagen] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    void imagenQR(texto).then((url) => vigente && setImagen(url));
    return () => {
      vigente = false;
    };
  }, [texto]);

  return (
    <div className="mx-auto w-full max-w-xs rounded-xl bg-white p-3">
      {imagen ? (
        // Imagen generada en el navegador (data URL): next/image no aplica.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imagen} alt={etiqueta} className="aspect-square w-full" />
      ) : (
        <div className="aspect-square w-full animate-pulse rounded bg-borde" aria-hidden="true" />
      )}
    </div>
  );
}
