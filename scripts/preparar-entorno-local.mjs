/**
 * Escribe .env.local con los datos del Supabase LOCAL (el de Docker), leídos de
 * `supabase status`. Así nadie copia claves a mano.
 *
 * Uso: npm run supabase:entorno   (con Supabase local encendido)
 *
 * Solo acepta direcciones locales (127.0.0.1 o localhost): este script nunca
 * escribe datos de un proyecto en la nube. .env.local está en .gitignore.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const estado = JSON.parse(
  execFileSync("npx", ["supabase", "status", "-o", "json"], {
    stdio: ["ignore", "pipe", "ignore"],
  }).toString(),
);

const urlApi = new URL(estado.API_URL);
if (!["127.0.0.1", "localhost"].includes(urlApi.hostname)) {
  console.error(`Supabase no es local (${urlApi.hostname}). No se escribe nada.`);
  process.exit(1);
}

const valores = {
  NEXT_PUBLIC_SUPABASE_URL: estado.API_URL,
  NEXT_PUBLIC_SUPABASE_CLAVE_PUBLICA: estado.PUBLISHABLE_KEY ?? estado.ANON_KEY,
  // Solo para las pruebas e2e (crean usuarios de prueba). No lleva NEXT_PUBLIC_,
  // así que nunca entra en el JavaScript que descarga el navegador.
  SUPABASE_CLAVE_SERVICIO_LOCAL: estado.SERVICE_ROLE_KEY,
  URL_CORREO_LOCAL: estado.MAILPIT_URL ?? estado.INBUCKET_URL,
};

const ruta = ".env.local";
// Se lee directamente (sin revisar antes si existe) para no dejar una ventana
// entre la revisión y la lectura en la que el archivo pueda cambiar.
let lineas = [];
try {
  lineas = readFileSync(ruta, "utf8").split("\n");
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
}
const ENCABEZADO = "# Generado por scripts/preparar-entorno-local.mjs (Supabase local)";
const restantes = lineas.filter((linea) => {
  const clave = linea.split("=")[0]?.trim();
  return clave && clave !== ENCABEZADO && !(clave in valores);
});
const contenido = [
  ...restantes,
  ENCABEZADO,
  ...Object.entries(valores).map(([clave, valor]) => `${clave}=${valor}`),
];

writeFileSync(ruta, `${contenido.join("\n")}\n`);
console.log("Listo: .env.local apunta al Supabase local", estado.API_URL);
