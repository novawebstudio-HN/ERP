/**
 * Excel sin librerías pesadas: un archivo .xlsx es un ZIP con unos cuantos XML.
 * Para comprimir y descomprimir se usa `fflate` (pequeña, sin dependencias).
 *
 * - crearExcel(): arma un .xlsx con una o varias hojas (encabezado en negrita,
 *   montos con dos decimales y columnas con un ancho razonable).
 * - leerTabla(): lee la primera hoja de un .xlsx o un .csv y devuelve filas de
 *   texto. Lo usa el importador de datos.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export type Celda = string | number | null | undefined;

export interface Columna {
  titulo: string;
  /** "monto" muestra el número con dos decimales y separador de miles. */
  tipo?: "texto" | "numero" | "monto";
}

export interface Hoja {
  nombre: string;
  columnas: Columna[];
  filas: Celda[][];
}

export const TIPO_EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function escaparXml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

/** 0 → A, 25 → Z, 26 → AA. */
export function letraDeColumna(indice: number): string {
  let resultado = "";
  let n = indice + 1;
  while (n > 0) {
    const resto = (n - 1) % 26;
    resultado = String.fromCharCode(65 + resto) + resultado;
    n = Math.floor((n - 1) / 26);
  }
  return resultado;
}

/** Excel no acepta ciertos caracteres en el nombre de la hoja y lo corta a 31. */
export function nombreDeHoja(nombre: string, usados: Set<string>): string {
  const base =
    nombre
      .replace(/[[\]:*?/\\]/g, " ")
      .trim()
      .slice(0, 31) || "Hoja";
  let candidato = base;
  for (let i = 2; usados.has(candidato.toLowerCase()); i += 1) {
    const sufijo = ` (${i})`;
    candidato = base.slice(0, 31 - sufijo.length) + sufijo;
  }
  usados.add(candidato.toLowerCase());
  return candidato;
}

function celdaXml(valor: Celda, referencia: string, estilo: number, columna?: Columna): string {
  if (valor === null || valor === undefined || valor === "") return "";
  if (typeof valor === "number" && Number.isFinite(valor)) {
    const s = columna?.tipo === "monto" ? 2 : estilo;
    return `<c r="${referencia}"${s ? ` s="${s}"` : ""}><v>${valor}</v></c>`;
  }
  // Un texto que empieza con = + - @ no se interpreta como fórmula: va como texto.
  return `<c r="${referencia}" t="inlineStr"${estilo ? ` s="${estilo}"` : ""}><is><t xml:space="preserve">${escaparXml(String(valor))}</t></is></c>`;
}

function hojaXml(hoja: Hoja): string {
  const anchos = hoja.columnas.map((c, i) =>
    Math.min(
      60,
      Math.max(
        10,
        c.titulo.length + 2,
        ...hoja.filas.map((f) => {
          const v = f[i];
          return v === null || v === undefined ? 0 : String(v).length + 2;
        }),
      ),
    ),
  );
  const cols = anchos
    .map((ancho, i) => `<col min="${i + 1}" max="${i + 1}" width="${ancho}" customWidth="1"/>`)
    .join("");
  const encabezado = `<row r="1">${hoja.columnas
    .map((c, i) => celdaXml(c.titulo, `${letraDeColumna(i)}1`, 1))
    .join("")}</row>`;
  const filas = hoja.filas
    .map(
      (fila, f) =>
        `<row r="${f + 2}">${fila
          .map((valor, i) => celdaXml(valor, `${letraDeColumna(i)}${f + 2}`, 0, hoja.columnas[i]))
          .join("")}</row>`,
    )
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    (cols ? `<cols>${cols}</cols>` : "") +
    `<sheetData>${encabezado}${filas}</sheetData></worksheet>`
  );
}

const ESTILOS =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
  `<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>` +
  `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
  `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
  `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="3">` +
  `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
  `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
  `<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `</cellXfs></styleSheet>`;

/** Arma el .xlsx con las hojas dadas. */
export function crearExcel(hojas: Hoja[]): Uint8Array {
  if (hojas.length === 0) throw new Error("El archivo necesita al menos una hoja.");
  const usados = new Set<string>();
  const nombres = hojas.map((h) => nombreDeHoja(h.nombre, usados));

  const archivos: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
        hojas
          .map(
            (_, i) =>
              `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
          )
          .join("") +
        `</Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets>${nombres
          .map((n, i) => `<sheet name="${escaparXml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
          .join("")}</sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        hojas
          .map(
            (_, i) =>
              `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
          )
          .join("") +
        `<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        `</Relationships>`,
    ),
    "xl/styles.xml": strToU8(ESTILOS),
  };
  hojas.forEach((hoja, i) => {
    archivos[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(hojaXml(hoja));
  });
  return zipSync(archivos, { level: 6 });
}

// -----------------------------------------------------------------------------
// Leer
// -----------------------------------------------------------------------------

function desescaparXml(texto: string): string {
  return texto
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

/** El texto de un nodo con uno o varios <t> (texto enriquecido). */
function textoDeNodo(xml: string): string {
  return [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map((m) => desescaparXml(m[1] ?? ""))
    .join("");
}

function indiceDeColumna(referencia: string): number {
  const letras = /^[A-Z]+/.exec(referencia)?.[0] ?? "A";
  let n = 0;
  for (const letra of letras) n = n * 26 + (letra.charCodeAt(0) - 64);
  return n - 1;
}

function leerXlsx(bytes: Uint8Array): string[][] {
  const archivos = unzipSync(bytes);
  const compartidos = archivos["xl/sharedStrings.xml"]
    ? [...strFromU8(archivos["xl/sharedStrings.xml"]).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
        textoDeNodo(m[1] ?? ""),
      )
    : [];
  const nombreHoja =
    Object.keys(archivos)
      .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
      .sort((a, b) => Number(/\d+/.exec(a)?.[0]) - Number(/\d+/.exec(b)?.[0]))[0] ?? "";
  const hoja = archivos[nombreHoja];
  if (!hoja) throw new Error("El archivo de Excel no trae ninguna hoja.");
  const xml = strFromU8(hoja);

  const filas: string[][] = [];
  for (const fila of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const valores: string[] = [];
    let siguiente = 0;
    for (const celda of (fila[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const atributos = celda[1] ?? "";
      const contenido = celda[2] ?? "";
      const referencia = / r="([A-Z]+\d+)"/.exec(atributos)?.[1];
      const columna = referencia ? indiceDeColumna(referencia) : siguiente;
      siguiente = columna + 1;
      const tipo = / t="(\w+)"/.exec(atributos)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(contenido)?.[1];
      let valor = "";
      if (tipo === "s") valor = compartidos[Number(v)] ?? "";
      else if (tipo === "inlineStr") valor = textoDeNodo(contenido);
      else if (v !== undefined) valor = desescaparXml(v);
      while (valores.length < columna) valores.push("");
      valores[columna] = valor;
    }
    filas.push(valores);
  }
  return filas;
}

/** Separa un CSV respetando comillas (también saltos de línea entre comillas). */
export function leerCsv(texto: string): string[][] {
  const sinBom = texto.replace(/^﻿/, "");
  const primera = sinBom.split(/\r?\n/, 1)[0] ?? "";
  const separador =
    (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ";" : ",";
  const filas: string[][] = [];
  let fila: string[] = [];
  let actual = "";
  let entreComillas = false;
  for (let i = 0; i < sinBom.length; i += 1) {
    const c = sinBom[i];
    if (entreComillas) {
      if (c === '"' && sinBom[i + 1] === '"') {
        actual += '"';
        i += 1;
      } else if (c === '"') entreComillas = false;
      else actual += c;
    } else if (c === '"') entreComillas = true;
    else if (c === separador) {
      fila.push(actual);
      actual = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && sinBom[i + 1] === "\n") i += 1;
      fila.push(actual);
      filas.push(fila);
      fila = [];
      actual = "";
    } else actual += c;
  }
  if (actual !== "" || fila.length > 0) {
    fila.push(actual);
    filas.push(fila);
  }
  return filas;
}

function decodificarTexto(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Lee un .xlsx o un .csv y devuelve sus filas (sin las vacías del final). */
export function leerTabla(bytes: Uint8Array): string[][] {
  const esZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const filas = esZip ? leerXlsx(bytes) : leerCsv(decodificarTexto(bytes));
  const limpias = filas.map((f) => f.map((v) => v.trim()));
  while (limpias.at(-1)?.every((v) => v === "")) limpias.pop();
  return limpias;
}

/** Descarga un archivo desde el navegador. */
export function descargarArchivo(bytes: Uint8Array | string, nombre: string, tipo: string) {
  const parte = typeof bytes === "string" ? bytes : new Uint8Array(bytes);
  const url = URL.createObjectURL(new Blob([parte], { type: tipo }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
