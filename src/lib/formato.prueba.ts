import { describe, expect, it } from "vitest";
import { formatearFecha, formatearLempiras } from "./formato";

describe("formatearLempiras", () => {
  it.each([
    [0, "L 0.00"],
    [5, "L 0.05"],
    [15000, "L 150.00"],
    [30000, "L 300.00"],
    [123450, "L 1,234.50"],
    [123456789, "L 1,234,567.89"],
    [-15000, "-L 150.00"],
  ])("%i centavos se muestran como %s", (centavos, esperado) => {
    expect(formatearLempiras(centavos)).toBe(esperado);
  });

  it("rechaza montos con decimales: los montos siempre van en centavos enteros", () => {
    expect(() => formatearLempiras(150.5)).toThrow(/centavos/);
  });

  it("rechaza valores que no son números válidos", () => {
    expect(() => formatearLempiras(Number.NaN)).toThrow();
    expect(() => formatearLempiras(Number.POSITIVE_INFINITY)).toThrow();
  });
});

describe("formatearFecha", () => {
  it("usa la zona horaria de Honduras", () => {
    // 2 de diciembre a las 23:00 en Honduras ya es 3 de diciembre en UTC.
    expect(formatearFecha("2026-12-03T05:00:00Z")).toMatch(/^2 dic/);
  });

  it("no corre al día anterior una fecha sin hora", () => {
    expect(formatearFecha("2026-12-01")).toMatch(/^1 dic/);
  });
});
