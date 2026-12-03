import { describe, expect, it } from "vitest";
import {
  aprobacionesQueFaltan,
  describirValor,
  describirVigencia,
  estadoDeFirmas,
  leerPorcentaje,
} from "./descuentos";

describe("describirValor", () => {
  it("describe porcentaje y monto fijo", () => {
    expect(describirValor({ tipo: "porcentaje", porcentaje: 10, monto_centavos: null })).toBe(
      "10 % de descuento",
    );
    expect(describirValor({ tipo: "monto_fijo", porcentaje: null, monto_centavos: 5000 })).toBe(
      "L 50.00 menos en cada cargo",
    );
  });
});

describe("describirVigencia", () => {
  it("con y sin fecha final", () => {
    expect(describirVigencia("2026-12-01", "2026-12-31")).toMatch(
      /^Del 1 dic 2026 al 31 dic 2026$/,
    );
    expect(describirVigencia("2026-12-01", null)).toMatch(/sin fecha final$/);
  });
});

describe("firmas", () => {
  const firmas = [
    { cargo_junta: "presidente", decision: "aprobar", comentario: null },
    { cargo_junta: "tesorero", decision: "rechazar", comentario: "No hay fondos" },
  ] as const;

  it("muestra qué cargo aprobó, rechazó o falta", () => {
    expect(estadoDeFirmas(firmas)).toEqual({
      presidente: "aprobar",
      secretario: "falta",
      tesorero: "rechazar",
    });
  });

  it("cuenta las aprobaciones que faltan", () => {
    expect(aprobacionesQueFaltan(firmas)).toBe(2);
    expect(aprobacionesQueFaltan([])).toBe(3);
  });
});

describe("leerPorcentaje", () => {
  it.each([
    ["10", 10],
    ["12.5 %", 12.5],
    ["7,25", 7.25],
    ["100", 100],
  ])("acepta %s", (texto, valor) => {
    expect(leerPorcentaje(texto)).toBe(valor);
  });

  it.each(["0", "101", "abc", "", "1.234"])("rechaza %j", (texto) => {
    expect(leerPorcentaje(texto)).toBeNull();
  });
});
