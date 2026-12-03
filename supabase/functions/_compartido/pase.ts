/**
 * Firma de los pases QR (Ed25519). Lo usa la Edge Function firmar-pase.
 *
 * El token es un JWT compacto firmado con EdDSA (Ed25519): la garita lo
 * verifica con la clave pública, sin internet (src/lib/garita/pase.ts).
 * Solo usa WebCrypto, que está en Deno y en Node: no descarga dependencias.
 *
 * Reclamos (cortos, para que el QR sea pequeño):
 *   jti  id del pase          cas  id de la casa      cod  código de la casa
 *   tip  "r" residente / "v" visita                   uu   1 si es de un solo uso
 *   nom  nombre de la visita  pla  placa              nbf/exp/iat  vigencia (segundos)
 */

export interface DatosPase {
  jti: string;
  casa_id: string;
  codigo_casa: string;
  tipo: "residente" | "visita";
  nombre_visita: string | null;
  placa: string | null;
  valido_desde: string;
  valido_hasta: string;
  uso_unico: boolean;
}

export interface ReclamosPase {
  jti: string;
  cas: string;
  cod: string;
  tip: "r" | "v";
  uu?: 1;
  nom?: string;
  pla?: string;
  nbf: number;
  exp: number;
  iat: number;
}

const segundos = (fecha: string | Date) => Math.floor(new Date(fecha).getTime() / 1000);

/** Convierte la fila del pase en los reclamos del token. */
export function reclamosDelPase(datos: DatosPase, ahora: Date = new Date()): ReclamosPase {
  return {
    jti: datos.jti,
    cas: datos.casa_id,
    cod: datos.codigo_casa,
    tip: datos.tipo === "residente" ? "r" : "v",
    ...(datos.uso_unico ? { uu: 1 as const } : {}),
    ...(datos.nombre_visita ? { nom: datos.nombre_visita } : {}),
    ...(datos.placa ? { pla: datos.placa } : {}),
    nbf: segundos(datos.valido_desde),
    exp: segundos(datos.valido_hasta),
    iat: segundos(ahora),
  };
}

function base64url(bytes: Uint8Array): string {
  let binario = "";
  for (const byte of bytes) binario += String.fromCharCode(byte);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const texto = (valor: unknown) => base64url(new TextEncoder().encode(JSON.stringify(valor)));

export interface ParDeClaves {
  /** Valor "x" de la JWK (base64url). */
  publica: string;
  /** Valor "d" de la JWK (base64url). */
  privada: string;
}

/** Crea un par de claves Ed25519 nuevo. */
export async function crearParDeClaves(): Promise<ParDeClaves> {
  const par = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", par.privateKey);
  if (!jwk.x || !jwk.d) throw new Error("No se pudo exportar la clave Ed25519.");
  return { publica: jwk.x, privada: jwk.d };
}

/** Identificador corto de la clave (para poder cambiarla sin romper los pases vigentes). */
export function idDeClave(clavePublica: string): string {
  return clavePublica.slice(0, 8);
}

/**
 * Firma los reclamos con la clave privada Ed25519.
 * `clavePrivada` y `clavePublica` son los valores "d" y "x" de la JWK, en base64url.
 */
export async function firmarPase(
  reclamos: ReclamosPase,
  clavePrivada: string,
  clavePublica: string,
): Promise<string> {
  const clave = await crypto.subtle.importKey(
    "jwk",
    { kty: "OKP", crv: "Ed25519", d: clavePrivada, x: clavePublica },
    { name: "Ed25519" },
    false,
    ["sign"],
  );
  const encabezado = texto({ alg: "EdDSA", typ: "JWT", kid: idDeClave(clavePublica) });
  const cuerpo = texto(reclamos);
  const firma = await crypto.subtle.sign(
    { name: "Ed25519" },
    clave,
    new TextEncoder().encode(`${encabezado}.${cuerpo}`),
  );
  return `${encabezado}.${cuerpo}.${base64url(new Uint8Array(firma))}`;
}
