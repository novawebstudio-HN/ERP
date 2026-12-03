import { describe, expect, it } from "vitest";
import {
  centavosATexto,
  enlaceWhatsApp,
  inicioDelMes,
  lempirasACentavos,
  mensajeDeErrorCobro,
  referenciaSugerida,
  resumirColonia,
  revisarComprobante,
  rutaComprobante,
  textoRecibo,
} from "./cobros";

describe("referenciaSugerida", () => {
  it("usa la casa sin guiones, el año y el mes de Honduras", () => {
    expect(referenciaSugerida("B-14", new Date("2026-12-15T12:00:00Z"))).toBe("B14-2026-12");
  });

  it("toma el mes de Honduras aunque en UTC ya sea el mes siguiente", () => {
    // 1 de enero a las 03:00 UTC = 31 de diciembre a las 21:00 en Honduras.
    expect(referenciaSugerida("a-01", new Date("2027-01-01T03:00:00Z"))).toBe("A01-2026-12");
  });
});

describe("lempirasACentavos", () => {
  it.each([
    ["450", 45000],
    ["450.5", 45050],
    ["1,234.50", 123450],
    ["L 300", 30000],
    ["L. 0.01", 1],
  ])("convierte %s", (texto, centavos) => {
    expect(lempirasACentavos(texto)).toBe(centavos);
  });

  it.each(["", "0", "abc", "12.345", "-5", "1.2.3"])("rechaza %j", (texto) => {
    expect(lempirasACentavos(texto)).toBeNull();
  });
});

describe("centavosATexto", () => {
  it("deja dos decimales", () => {
    expect(centavosATexto(45000)).toBe("450.00");
    expect(centavosATexto(5)).toBe("0.05");
  });
});

describe("revisarComprobante", () => {
  it("acepta fotos y PDF de hasta 10 MB", () => {
    expect(revisarComprobante({ type: "image/jpeg", size: 2_000_000 })).toBeNull();
    expect(revisarComprobante({ type: "application/pdf", size: 10 * 1024 * 1024 })).toBeNull();
  });

  it("rechaza otros tipos y archivos muy pesados", () => {
    expect(revisarComprobante({ type: "text/plain", size: 10 })).toMatch(/foto/);
    expect(revisarComprobante({ type: "image/png", size: 11 * 1024 * 1024 })).toMatch(/10 MB/);
  });
});

describe("rutaComprobante", () => {
  it("guarda el archivo en la carpeta de la casa", () => {
    const ruta = rutaComprobante("casa-1", "Foto Pago.JPEG", "abc");
    expect(ruta).toMatch(/^casa-1\/\d{4}-\d{2}-\d{2}-abc\.jpeg$/);
  });

  it("usa jpg si el archivo no tiene extensión", () => {
    expect(rutaComprobante("c", "captura", "x")).toMatch(/\.jpg$/);
  });
});

describe("resumirColonia", () => {
  it("cuenta casas al día y en mora y suma lo vencido", () => {
    const resumen = resumirColonia([
      { en_mora: false, pendiente_centavos: 45000, vencido_centavos: 0 },
      { en_mora: true, pendiente_centavos: 135000, vencido_centavos: 90000 },
      { en_mora: null, pendiente_centavos: null, vencido_centavos: null },
    ]);
    expect(resumen).toEqual({
      casas: 3,
      alDia: 2,
      enMora: 1,
      vencidoCentavos: 90000,
      pendienteCentavos: 180000,
    });
  });
});

describe("inicioDelMes", () => {
  it("usa la fecha de Honduras", () => {
    expect(inicioDelMes(new Date("2027-01-01T03:00:00Z"))).toBe("2026-12-01");
    expect(inicioDelMes(new Date("2026-12-15T18:00:00Z"))).toBe("2026-12-01");
  });
});

describe("textoRecibo", () => {
  it("incluye el número con ceros, la casa y el monto", () => {
    const texto = textoRecibo({
      numero: 12,
      casa: "B-14",
      montoCentavos: 45000,
      fecha: "2026-12-03",
      nota: "Diciembre",
    });
    expect(texto).toContain("Recibo N.º 000012");
    expect(texto).toContain("Casa: B-14");
    expect(texto).toContain("Monto: L 450.00");
    expect(texto).toContain("Nota: Diciembre");
  });
});

describe("enlaceWhatsApp", () => {
  it("codifica el texto", () => {
    expect(enlaceWhatsApp("Hola mundo\nN.º 1")).toBe(
      "https://wa.me/?text=Hola%20mundo%0AN.%C2%BA%201",
    );
  });
});

describe("mensajeDeErrorCobro", () => {
  it("muestra el mensaje de negocio de la base de datos", () => {
    expect(mensajeDeErrorCobro({ code: "22023", message: "Escribe el motivo." })).toBe(
      "Escribe el motivo.",
    );
  });

  it("explica la falta de permisos", () => {
    expect(mensajeDeErrorCobro({ code: "42501" })).toMatch(/permiso/);
  });
});
