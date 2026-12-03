import { describe, expect, it } from "vitest";
import {
  depositosRecibidos,
  ExtractoInvalidoError,
  huellaDelArchivo,
  leerExtractoBac,
  mensajeExtractoInvalido,
  movimientosParaImportar,
  ultimos4DeLaCuenta,
} from "./extracto-bac";
import { CREDITOS, DEBITOS, extractoBac, textoExtracto } from "./extracto-de-prueba";

function motivo(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (error) {
    if (error instanceof ExtractoInvalidoError) return error.motivo;
    throw error;
  }
  return undefined;
}

const utf8 = (texto: string) => new TextEncoder().encode(texto);

describe("leerExtractoBac: secciones", () => {
  it("lee la cuenta de la cabecera", () => {
    const { cuenta } = leerExtractoBac(extractoBac());
    expect(cuenta).toMatchObject({
      numeroCliente: "1234567",
      titular: "TITULAR DE PRUEBA",
      cuenta: "900112233",
      moneda: "HNL",
      saldoInicialCentavos: 100000,
    });
  });

  it("lee los movimientos del detalle y no toma los totales como movimientos", () => {
    const { movimientos } = leerExtractoBac(extractoBac());
    expect(movimientos).toHaveLength(5);
    expect(movimientos[0]).toEqual({
      fecha: "2026-09-02",
      referencia: "412000001",
      codigo: "TF",
      descripcion: "TEF DE:VECINA DE PRUEBA UNO",
      debitoCentavos: 0,
      creditoCentavos: 45000,
      balanceCentavos: 145000,
    });
  });

  it("rechaza un archivo sin detalle o que no es un extracto", () => {
    expect(motivo(() => leerExtractoBac(extractoBac({ sinDetalle: true })))).toBe(
      "sin_detalle_de_movimientos",
    );
    expect(motivo(() => leerExtractoBac(utf8("nombre,correo\nAna,ana@x.hn")))).toBe(
      "sin_cabecera_de_cuenta",
    );
    expect(motivo(() => leerExtractoBac(utf8("  \r\n ")))).toBe("archivo_vacio");
  });

  it("lee el archivo en Windows-1252 y también una copia guardada en UTF-8", () => {
    expect(leerExtractoBac(extractoBac()).movimientos).toHaveLength(5);
    expect(leerExtractoBac(utf8(`﻿${textoExtracto()}`)).movimientos).toHaveLength(5);
  });

  it("funciona sin la sección de totales", () => {
    expect(leerExtractoBac(extractoBac({ sinTotales: true })).movimientos).toHaveLength(5);
  });
});

describe("leerExtractoBac: montos y fechas", () => {
  it("guarda centavos enteros sin errores de coma flotante", () => {
    const { movimientos } = leerExtractoBac(
      extractoBac({ movimientos: [{ ...CREDITOS[0], credito: "150.10" }] }),
    );
    expect(movimientos[0]?.creditoCentavos).toBe(15010);
  });

  it("acepta el separador de miles entrecomillado", () => {
    const { movimientos } = leerExtractoBac(
      extractoBac({ movimientos: [{ ...CREDITOS[0], credito: '"1,234.56"' }] }),
    );
    expect(movimientos[0]?.creditoCentavos).toBe(123456);
  });

  it("no adivina un monto que no entiende", () => {
    expect(
      motivo(() =>
        leerExtractoBac(extractoBac({ movimientos: [{ ...CREDITOS[0], credito: "1.2.3" }] })),
      ),
    ).toBe("monto_invalido");
  });

  it("rechaza una fecha que no existe", () => {
    expect(
      motivo(() =>
        leerExtractoBac(extractoBac({ movimientos: [{ ...CREDITOS[0], fecha: "31/02/2026" }] })),
      ),
    ).toBe("fecha_invalida");
  });
});

describe("leerExtractoBac: desconfianza", () => {
  it("rechaza un archivo cuyas filas no suman", () => {
    const filas = [CREDITOS[0], { ...CREDITOS[1], balance: "9999.00" }];
    expect(motivo(() => leerExtractoBac(extractoBac({ movimientos: filas })))).toBe(
      "balance_no_cuadra",
    );
  });

  it("rechaza un depósito agregado a mano", () => {
    const lineas = textoExtracto().split("\r\n");
    const detalle = lineas.findIndex((l) => l.startsWith("Fecha de Transacci"));
    lineas.splice(
      detalle + 2,
      0,
      "02/09/2026, 412999999, TF, INVENTADO                     , 0.00, 450.00, 1450.00 ",
    );
    expect(motivo(() => leerExtractoBac(utf8(lineas.join("\r\n"))))).toBe("balance_no_cuadra");
  });

  it("no se desalinea con una descripción que trae coma", () => {
    const { movimientos } = leerExtractoBac(
      extractoBac({ movimientos: [{ ...CREDITOS[0], descripcion: "PAGO, CASA B-14" }] }),
    );
    expect(movimientos[0]).toMatchObject({
      descripcion: "PAGO, CASA B-14",
      creditoCentavos: 45000,
    });
  });
});

describe("lo que se manda a la base", () => {
  it("solo los créditos son depósitos", () => {
    const extracto = leerExtractoBac(extractoBac());
    expect(depositosRecibidos(extracto).map((m) => m.referencia)).toEqual(
      CREDITOS.map((c) => c.referencia),
    );
    expect(depositosRecibidos(extracto).some((m) => m.referencia === DEBITOS[0].referencia)).toBe(
      false,
    );
  });

  it("entrega los movimientos con los nombres que espera importar_extracto", () => {
    const [primero] = movimientosParaImportar(leerExtractoBac(extractoBac()));
    expect(primero).toEqual({
      fecha: "2026-09-02",
      referencia: "412000001",
      codigo: "TF",
      descripcion: "TEF DE:VECINA DE PRUEBA UNO",
      debito_centavos: 0,
      credito_centavos: 45000,
      balance_centavos: 145000,
    });
  });

  it("da los últimos 4 dígitos de la cuenta", () => {
    expect(ultimos4DeLaCuenta(leerExtractoBac(extractoBac({ cuenta: "9001-1223-3" })))).toBe(
      "2233",
    );
  });

  it("el archivo tiene su propia huella SHA-256", async () => {
    const huella = await huellaDelArchivo(extractoBac());
    expect(huella).toMatch(/^[0-9a-f]{64}$/);
    expect(await huellaDelArchivo(extractoBac())).toBe(huella);
    expect(await huellaDelArchivo(extractoBac({ saldoInicial: "10.00" }))).not.toBe(huella);
  });

  it("explica cada rechazo en palabras", () => {
    expect(mensajeExtractoInvalido("balance_no_cuadra")).toContain("no cuadra");
    expect(mensajeExtractoInvalido("sin_cabecera_de_cuenta")).toContain("BAC");
  });
});
