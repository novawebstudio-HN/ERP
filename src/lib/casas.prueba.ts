import { describe, expect, it } from "vitest";
import { bloqueDelCodigo, generarCodigos, normalizarCodigo, revisarCodigo } from "./casas";

describe("normalizarCodigo y revisarCodigo", () => {
  it("limpia espacios y pasa a mayúsculas", () => {
    expect(normalizarCodigo("  b-14 ")).toBe("B-14");
    expect(normalizarCodigo("b 14")).toBe("B14");
  });

  it.each([
    ["B-14", null],
    ["A-01", null],
    ["12", null],
    ["", "Escribe el código de la casa."],
    ["B_14", "Usa solo letras, números y guiones. Ej. B-14."],
    ["B--14", "Usa solo letras, números y guiones. Ej. B-14."],
    ["-14", "Usa solo letras, números y guiones. Ej. B-14."],
  ])("%s → %s", (codigo, esperado) => {
    expect(revisarCodigo(codigo)).toBe(esperado);
  });
});

describe("generarCodigos", () => {
  it("genera un bloque con cero a la izquierda", () => {
    expect(generarCodigos({ bloque: "b", desde: 1, hasta: 3, conCero: true })).toEqual({
      valido: true,
      codigos: ["B-01", "B-02", "B-03"],
    });
  });

  it("ajusta el ancho a la cantidad de dígitos del último número", () => {
    const resultado = generarCodigos({ bloque: "C", desde: 99, hasta: 101, conCero: true });
    expect(resultado).toEqual({ valido: true, codigos: ["C-099", "C-100", "C-101"] });
  });

  it("sin cero a la izquierda", () => {
    expect(generarCodigos({ bloque: "A", desde: 9, hasta: 10, conCero: false })).toEqual({
      valido: true,
      codigos: ["A-9", "A-10"],
    });
  });

  it.each([
    [{ bloque: "", desde: 1, hasta: 2, conCero: true }, "Escribe la letra"],
    [{ bloque: "B-1", desde: 1, hasta: 2, conCero: true }, "solo letras o números"],
    [{ bloque: "B", desde: 0, hasta: 2, conCero: true }, "enteros desde 1"],
    [{ bloque: "B", desde: 1.5, hasta: 2, conCero: true }, "enteros desde 1"],
    [{ bloque: "B", desde: 5, hasta: 2, conCero: true }, "mayor o igual"],
    [{ bloque: "B", desde: 1, hasta: 501, conCero: true }, "hasta 500"],
  ])("rechaza %o", (lote, parteDelError) => {
    const resultado = generarCodigos(lote);
    expect(resultado.valido).toBe(false);
    if (!resultado.valido) expect(resultado.error).toContain(parteDelError);
  });
});

describe("bloqueDelCodigo", () => {
  it("toma lo que va antes del guion", () => {
    expect(bloqueDelCodigo("B-14")).toBe("B");
    expect(bloqueDelCodigo("14")).toBeNull();
  });
});
