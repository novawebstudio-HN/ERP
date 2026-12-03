/**
 * Ayudas para los pases de visita que crea el residente.
 * Honduras usa UTC−6 todo el año (sin horario de verano).
 */
import { formatearFechaHora } from "@/lib/formato";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

const DESFASE_HONDURAS = "-06:00";

/** Hoy en Honduras como "AAAA-MM-DD". */
export function hoyEnHonduras(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "America/Tegucigalpa",
  }).format(ahora);
}

/**
 * Vigencia de un pase de visita: desde el inicio del día elegido (o desde ahora,
 * si es hoy) hasta las 23:59 del último día. Devuelve null si las fechas no
 * tienen sentido.
 */
export function vigenciaDeVisita(
  dia: string,
  hasta: string | null,
  ahora: Date = new Date(),
): { desde: Date; hasta: Date } | null {
  const formato = /^\d{4}-\d{2}-\d{2}$/;
  const ultimo = hasta || dia;
  if (!formato.test(dia) || !formato.test(ultimo) || ultimo < dia) return null;
  if (dia < hoyEnHonduras(ahora)) return null;
  const inicio = new Date(`${dia}T00:00:00${DESFASE_HONDURAS}`);
  const fin = new Date(`${ultimo}T23:59:59${DESFASE_HONDURAS}`);
  return { desde: inicio < ahora ? ahora : inicio, hasta: fin };
}

/** Placa en el formato que guarda la base (mayúsculas, sin espacios). */
export function normalizarPlaca(texto: string): string | null {
  const limpia = texto.toUpperCase().replace(/[^A-Z0-9-]/g, "");
  return limpia || null;
}

/** Mensaje para mandar el pase por WhatsApp. */
export function mensajeDelPase(pase: {
  nombreVisita: string | null;
  codigoCasa: string;
  validoDesde: Date | string;
  validoHasta: Date | string;
  enlace: string;
}): string {
  return [
    `Hola${pase.nombreVisita ? ` ${pase.nombreVisita}` : ""}, este es tu pase para entrar a la Colonia Las Colinas (casa ${pase.codigoCasa}).`,
    `Vale de ${formatearFechaHora(pase.validoDesde)} a ${formatearFechaHora(pase.validoHasta)}.`,
    `Abre el enlace y muestra el código QR en la garita: ${pase.enlace}`,
  ].join("\n");
}

/** Pide a la Edge Function el token firmado del pase. */
export async function obtenerTokenDelPase(
  paseId: string,
): Promise<{ token: string } | { error: string }> {
  const { data, error } = await obtenerClienteSupabase().functions.invoke<{ token: string }>(
    "firmar-pase",
    { body: { pase_id: paseId } },
  );
  if (error || !data?.token) {
    const respuesta = (error as { context?: unknown } | null)?.context;
    if (respuesta instanceof Response) {
      const cuerpo = (await respuesta.json().catch(() => null)) as { error?: string } | null;
      if (cuerpo?.error) return { error: cuerpo.error };
    }
    return { error: "No se pudo preparar el código QR. Revisa tu conexión e intenta de nuevo." };
  }
  return { token: data.token };
}
