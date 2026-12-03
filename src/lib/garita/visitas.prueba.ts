import { describe, expect, it } from "vitest";
import { hoyEnHonduras, mensajeDelPase, normalizarPlaca, vigenciaDeVisita } from "./visitas";

// 5 de diciembre de 2026, 10:00 a. m. en Honduras.
const AHORA = new Date("2026-12-05T16:00:00Z");

describe("vigenciaDeVisita", () => {
  it("un pase para hoy vale desde ahora hasta las 23:59 de Honduras", () => {
    expect(vigenciaDeVisita("2026-12-05", null, AHORA)).toEqual({
      desde: AHORA,
      hasta: new Date("2026-12-06T05:59:59Z"),
    });
  });

  it("un pase para otro día empieza a la medianoche de ese día", () => {
    expect(vigenciaDeVisita("2026-12-07", "2026-12-08", AHORA)).toEqual({
      desde: new Date("2026-12-07T06:00:00Z"),
      hasta: new Date("2026-12-09T05:59:59Z"),
    });
  });

  it("no acepta días pasados ni un final antes del inicio", () => {
    expect(vigenciaDeVisita("2026-12-04", null, AHORA)).toBeNull();
    expect(vigenciaDeVisita("2026-12-07", "2026-12-06", AHORA)).toBeNull();
    expect(vigenciaDeVisita("", null, AHORA)).toBeNull();
  });

  it("usa el día de Honduras, no el de UTC", () => {
    // 11:30 p. m. del 5 en Honduras ya es 6 en UTC.
    expect(hoyEnHonduras(new Date("2026-12-06T05:30:00Z"))).toBe("2026-12-05");
  });
});

describe("otras ayudas", () => {
  it("normaliza la placa", () => {
    expect(normalizarPlaca(" hab 1234 ")).toBe("HAB1234");
    expect(normalizarPlaca("  ")).toBeNull();
  });

  it("el mensaje de WhatsApp lleva el enlace y la casa", () => {
    const texto = mensajeDelPase({
      nombreVisita: "Carlos",
      codigoCasa: "B-14",
      validoDesde: AHORA,
      validoHasta: new Date("2026-12-06T05:59:59Z"),
      enlace: "https://ejemplo.hn/ERP/pase/#a.b.c",
    });
    expect(texto).toContain("Hola Carlos");
    expect(texto).toContain("casa B-14");
    expect(texto).toContain("https://ejemplo.hn/ERP/pase/#a.b.c");
  });
});
