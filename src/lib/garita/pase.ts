/**
 * Pases QR en la app: leer y verificar el token firmado, y decidir si la
 * persona puede pasar. Todo funciona sin internet: la firma se revisa con las
 * claves públicas que la garita guarda en el celular (vienen de
 * configuracion.pases_claves_publicas).
 *
 * El formato del token lo define supabase/functions/_compartido/pase.ts.
 */
import { compactVerify, decodeJwt, decodeProtectedHeader, importJWK } from "jose";

export interface Pase {
  jti: string;
  casaId: string;
  codigoCasa: string;
  tipo: "residente" | "visita";
  usoUnico: boolean;
  nombreVisita: string | null;
  placa: string | null;
  validoDesde: Date;
  validoHasta: Date;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Convierte los reclamos del token en un pase. Devuelve null si no tienen la forma esperada. */
export function paseDeReclamos(reclamos: Record<string, unknown>): Pase | null {
  const { jti, cas, cod, tip, uu, nom, pla, nbf, exp } = reclamos;
  if (
    typeof jti !== "string" ||
    !UUID.test(jti) ||
    typeof cas !== "string" ||
    !UUID.test(cas) ||
    typeof cod !== "string" ||
    (tip !== "r" && tip !== "v") ||
    typeof nbf !== "number" ||
    typeof exp !== "number" ||
    exp <= nbf
  ) {
    return null;
  }
  return {
    jti,
    casaId: cas,
    codigoCasa: cod,
    tipo: tip === "r" ? "residente" : "visita",
    usoUnico: uu === 1 || uu === true,
    nombreVisita: typeof nom === "string" ? nom : null,
    placa: typeof pla === "string" ? pla : null,
    validoDesde: new Date(nbf * 1000),
    validoHasta: new Date(exp * 1000),
  };
}

/** Lee el pase SIN verificar la firma (para mostrarlo a quien lo recibe). */
export function leerPaseSinVerificar(token: string): Pase | null {
  try {
    return paseDeReclamos(decodeJwt(token.trim()));
  } catch {
    return null;
  }
}

/** Lee las claves públicas guardadas en la configuración (lista de textos). */
export function leerClavesPublicas(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return valor.filter(
    (clave): clave is string => typeof clave === "string" && /^[A-Za-z0-9_-]{43}$/.test(clave),
  );
}

export type ResultadoFirma =
  | { valida: true; pase: Pase }
  | { valida: false; motivo: "formato" | "firma" | "sin_claves" | "navegador" };

/**
 * Verifica la firma Ed25519 del token con las claves públicas. No revisa
 * fechas ni listas: eso lo hace evaluarPase().
 */
export async function verificarFirma(
  token: string,
  clavesPublicas: readonly string[],
): Promise<ResultadoFirma> {
  if (clavesPublicas.length === 0) return { valida: false, motivo: "sin_claves" };
  const limpio = token.trim();
  let kid: string | undefined;
  try {
    const encabezado = decodeProtectedHeader(limpio);
    if (encabezado.alg !== "EdDSA") return { valida: false, motivo: "formato" };
    kid = encabezado.kid;
  } catch {
    return { valida: false, motivo: "formato" };
  }
  // Primero la clave que indica el token; si no la nombra, se prueban todas.
  const candidatas = clavesPublicas.filter((x) => !kid || x.startsWith(kid));
  for (const x of candidatas) {
    try {
      const clave = await importJWK({ kty: "OKP", crv: "Ed25519", x }, "EdDSA");
      const { payload } = await compactVerify(limpio, clave, { algorithms: ["EdDSA"] });
      const pase = paseDeReclamos(JSON.parse(new TextDecoder().decode(payload)));
      return pase ? { valida: true, pase } : { valida: false, motivo: "formato" };
    } catch (error) {
      const codigo = (error as { code?: string }).code;
      if (codigo === "ERR_JOSE_NOT_SUPPORTED") return { valida: false, motivo: "navegador" };
      if (codigo === "ERR_JWS_SIGNATURE_VERIFICATION_FAILED") continue;
      return { valida: false, motivo: "formato" };
    }
  }
  return { valida: false, motivo: "firma" };
}

export interface ListasGarita {
  revocados: ReadonlySet<string>;
  usados: ReadonlySet<string>;
}

export type Decision =
  | { puedePasar: true; aviso?: string }
  | {
      puedePasar: false;
      motivo: "revocado" | "vencido" | "todavia_no" | "ya_usado";
      texto: string;
    };

/** Margen para relojes un poco desfasados entre celulares. */
const TOLERANCIA_MS = 5 * 60 * 1000;

/** Decide si el pase deja pasar ahora, con las listas guardadas en el celular. */
export function evaluarPase(
  pase: Pase,
  listas: ListasGarita,
  ahora: Date = new Date(),
  direccion: "entrada" | "salida" = "entrada",
): Decision {
  if (listas.revocados.has(pase.jti)) {
    return { puedePasar: false, motivo: "revocado", texto: "Este pase fue revocado." };
  }
  // La salida siempre se registra, aunque el pase haya vencido.
  if (direccion === "salida") return { puedePasar: true };
  if (ahora.getTime() > pase.validoHasta.getTime() + TOLERANCIA_MS) {
    return { puedePasar: false, motivo: "vencido", texto: "Este pase ya venció." };
  }
  if (ahora.getTime() < pase.validoDesde.getTime() - TOLERANCIA_MS) {
    return { puedePasar: false, motivo: "todavia_no", texto: "Este pase todavía no es válido." };
  }
  if (pase.usoUnico && listas.usados.has(pase.jti)) {
    return {
      puedePasar: false,
      motivo: "ya_usado",
      texto: "Este pase de un solo uso ya se usó para entrar.",
    };
  }
  return { puedePasar: true };
}

export const TEXTO_FIRMA_INVALIDA: Record<
  Exclude<ResultadoFirma, { valida: true }>["motivo"],
  string
> = {
  formato: "Este código no es un pase de Las Colinas.",
  firma: "La firma del pase no es válida. Puede ser falso.",
  sin_claves: "Este celular todavía no tiene la clave de los pases. Conéctalo a internet una vez.",
  navegador:
    "Este navegador no puede verificar pases. Actualiza Chrome o Safari a la última versión.",
};

/**
 * Enlace que abre el pase en el celular de la visita. El token va después
 * del "#": el navegador no lo manda a ningún servidor.
 */
export function enlaceDelPase(token: string, origen: string, rutaBase = ""): string {
  return `${origen}${rutaBase}/pase/#${token}`;
}

/** Texto corto del pase para listas y registros. */
export function describirPase(pase: Pick<Pase, "tipo" | "nombreVisita">): string {
  return pase.tipo === "residente" ? "Residente" : `Visita: ${pase.nombreVisita ?? "sin nombre"}`;
}
