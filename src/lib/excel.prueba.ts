// @vitest-environment node
// (En jsdom, TextEncoder devuelve un Uint8Array de otro "realm" y fflate no lo reconoce; en el navegador no pasa.)
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { crearExcel, leerCsv, leerTabla, letraDeColumna, nombreDeHoja } from "./excel";

describe("crearExcel", () => {
  const archivo = crearExcel([
    {
      nombre: "Pagos: diciembre/2026",
      columnas: [{ titulo: "Casa" }, { titulo: "Monto", tipo: "monto" }, { titulo: "Nota" }],
      filas: [
        ["B-14", 450, "Pagó <todo> & más"],
        ["A-01", 1234.5, null],
        ["=SUMA(1)", 0, ""],
      ],
    },
    { nombre: "Resumen", columnas: [{ titulo: "Total" }], filas: [[1684.5]] },
  ]);

  it("es un ZIP con las partes que pide Excel", () => {
    const partes = Object.keys(unzipSync(archivo)).sort();
    expect(partes).toEqual(
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "xl/_rels/workbook.xml.rels",
        "xl/styles.xml",
        "xl/workbook.xml",
        "xl/worksheets/sheet1.xml",
        "xl/worksheets/sheet2.xml",
      ].sort(),
    );
  });

  it("limpia el nombre de la hoja y escapa el texto", () => {
    const partes = unzipSync(archivo);
    expect(strFromU8(partes["xl/workbook.xml"] ?? new Uint8Array())).toContain(
      'name="Pagos  diciembre 2026"',
    );
    expect(strFromU8(partes["xl/worksheets/sheet1.xml"] ?? new Uint8Array())).toContain(
      "Pagó &lt;todo&gt; &amp; más",
    );
  });

  it("los montos van como número con dos decimales", () => {
    const hoja = strFromU8(unzipSync(archivo)["xl/worksheets/sheet1.xml"] ?? new Uint8Array());
    expect(hoja).toContain('<c r="B3" s="2"><v>1234.5</v></c>');
  });

  it("un texto que parece fórmula queda como texto", () => {
    const hoja = strFromU8(unzipSync(archivo)["xl/worksheets/sheet1.xml"] ?? new Uint8Array());
    expect(hoja).not.toContain("<f>");
    expect(hoja).toContain("=SUMA(1)</t>");
  });

  it("se vuelve a leer igual", () => {
    expect(leerTabla(archivo)).toEqual([
      ["Casa", "Monto", "Nota"],
      ["B-14", "450", "Pagó <todo> & más"],
      ["A-01", "1234.5"],
      ["=SUMA(1)", "0"],
    ]);
  });

  it("no se arma sin hojas", () => {
    expect(() => crearExcel([])).toThrow();
  });
});

describe("utilidades", () => {
  it("letras de columna", () => {
    expect([0, 25, 26, 27, 701].map(letraDeColumna)).toEqual(["A", "Z", "AA", "AB", "ZZ"]);
  });

  it("nombres de hoja únicos y cortos", () => {
    const usados = new Set<string>();
    expect(nombreDeHoja("Mora", usados)).toBe("Mora");
    expect(nombreDeHoja("mora", usados)).toBe("mora (2)");
    expect(nombreDeHoja("x".repeat(40), usados)).toHaveLength(31);
  });
});

describe("leerCsv y leerTabla", () => {
  it("lee comillas, comas dentro de comillas y saltos de línea", () => {
    expect(leerCsv('a,b\r\n"1,5","dijo ""hola"""\n"dos\nlíneas",x')).toEqual([
      ["a", "b"],
      ["1,5", 'dijo "hola"'],
      ["dos\nlíneas", "x"],
    ]);
  });

  it("reconoce el punto y coma que usa Excel en español", () => {
    expect(leerCsv("casa;bloque\nB-14;B")).toEqual([
      ["casa", "bloque"],
      ["B-14", "B"],
    ]);
  });

  it("lee un CSV en Windows-1252 y quita filas vacías del final", () => {
    const bytes = new Uint8Array([0x6e, 0x6f, 0x6d, 0x0a, 0x4a, 0x6f, 0x73, 0xe9, 0x0a, 0x0a]);
    expect(leerTabla(bytes)).toEqual([["nom"], ["José"]]);
  });
});
