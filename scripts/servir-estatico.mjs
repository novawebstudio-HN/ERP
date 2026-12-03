// Servidor estático mínimo para probar el build (out/) igual que en GitHub Pages:
// respeta la ruta base y sirve /ruta/ como /ruta/index.html.
// Uso: npm run servir   (después de npm run build)
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

const raiz = path.resolve("out");
const rutaBase = process.env.NEXT_PUBLIC_RUTA_BASE ?? "";
const puerto = Number(process.env.PUERTO ?? 4173);

const tipos = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

async function buscarArchivo(rutaPedida) {
  const candidatos = rutaPedida.endsWith("/")
    ? [path.join(rutaPedida, "index.html")]
    : [rutaPedida, path.join(rutaPedida, "index.html"), `${rutaPedida}.html`];
  for (const candidato of candidatos) {
    const completo = path.join(raiz, candidato);
    // Evita salir de out/ con rutas como /../../etc/passwd
    if (!completo.startsWith(raiz)) return null;
    try {
      if ((await stat(completo)).isFile()) return completo;
    } catch {
      // sigue con el siguiente candidato
    }
  }
  return null;
}

createServer(async (pedido, respuesta) => {
  const url = new URL(pedido.url ?? "/", "http://localhost");
  let ruta = decodeURIComponent(url.pathname);

  if (rutaBase) {
    if (ruta === rutaBase) {
      respuesta.writeHead(301, { Location: `${rutaBase}/` }).end();
      return;
    }
    if (!ruta.startsWith(`${rutaBase}/`)) {
      respuesta.writeHead(404).end("No encontrado");
      return;
    }
    ruta = ruta.slice(rutaBase.length);
  }

  const archivo = await buscarArchivo(ruta);
  if (!archivo) {
    const pagina404 = path.join(raiz, "404.html");
    respuesta.writeHead(404, { "Content-Type": tipos[".html"] });
    createReadStream(pagina404)
      .on("error", () => respuesta.end("No encontrado"))
      .pipe(respuesta);
    return;
  }

  respuesta.writeHead(200, {
    "Content-Type": tipos[path.extname(archivo)] ?? "application/octet-stream",
    "Cache-Control": archivo.endsWith("sw.js") ? "no-cache" : "public, max-age=0",
  });
  createReadStream(archivo).pipe(respuesta);
}).listen(puerto, () => {
  console.log(`Sirviendo out/ en http://localhost:${puerto}${rutaBase}/`);
});
