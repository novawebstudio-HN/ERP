import { createHmac } from "node:crypto";

/**
 * Genera el código de 6 dígitos de una app autenticadora (TOTP, RFC 6238), para
 * que las pruebas e2e puedan completar la verificación en dos pasos.
 */
const ALFABETO_BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function decodificarBase32(texto: string): Buffer {
  const limpio = texto.replace(/=+$/, "").replace(/\s+/g, "").toUpperCase();
  let bits = "";
  for (const letra of limpio) {
    const valor = ALFABETO_BASE32.indexOf(letra);
    if (valor < 0) throw new Error(`Carácter inválido en el secreto: ${letra}`);
    bits += valor.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function codigoTotp(secreto: string, ahora = Date.now()): string {
  const contador = Math.floor(ahora / 1000 / 30);
  const mensaje = Buffer.alloc(8);
  mensaje.writeBigUInt64BE(BigInt(contador));
  const hmac = createHmac("sha1", decodificarBase32(secreto)).update(mensaje).digest();
  const desplazamiento = hmac[hmac.length - 1]! & 0x0f;
  const numero = (hmac.readUInt32BE(desplazamiento) & 0x7fffffff) % 1_000_000;
  return numero.toString().padStart(6, "0");
}
