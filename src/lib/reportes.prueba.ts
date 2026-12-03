import { describe, expect, it } from "vitest";
import {
  diasDelMes,
  filasCuadre,
  hojaMora,
  hojaPagos,
  hojaResumenPagos,
  mesesRecientes,
  nombreArchivo,
  rangoEnHonduras,
  reporteMora,
  resumirDescuentos,
  resumirPagos,
  type CuadreMes,
  type PagoParaReporte,
} from "./reportes";

describe("fechas", () => {
  it("primer y último día del mes, también en febrero", () => {
    expect(diasDelMes("2026-12-01")).toEqual({ desde: "2026-12-01", hasta: "2026-12-31" });
    expect(diasDelMes("2028-02-01")).toEqual({ desde: "2028-02-01", hasta: "2028-02-29" });
  });

  it("el rango usa la medianoche de Honduras y el fin es exclusivo", () => {
    expect(rangoEnHonduras("2026-12-01", "2026-12-31")).toEqual({
      inicio: "2026-12-01T06:00:00.000Z",
      fin: "2027-01-01T06:00:00.000Z",
    });
  });

  it("meses recientes, cruzando el año", () => {
    expect(mesesRecientes("2027-02-01", 4)).toEqual([
      "2027-02-01",
      "2027-01-01",
      "2026-12-01",
      "2026-11-01",
    ]);
  });
});

describe("reporteMora", () => {
  const estados = [
    {
      casa_id: "a",
      codigo: "A-01",
      pendiente_centavos: 0,
      vencido_centavos: 0,
      saldo_a_favor_centavos: 500,
      en_mora: false,
    },
    {
      casa_id: "b",
      codigo: "B-12",
      pendiente_centavos: 135000,
      vencido_centavos: 90000,
      saldo_a_favor_centavos: 0,
      en_mora: true,
    },
    {
      casa_id: "c",
      codigo: "B-2",
      pendiente_centavos: 45000,
      vencido_centavos: 45000,
      saldo_a_favor_centavos: 0,
      en_mora: true,
    },
  ];
  const vencidos = [
    { casa_id: "b", periodo: "2026-11-01", saldo_centavos: 45000 },
    { casa_id: "b", periodo: "2026-10-01", saldo_centavos: 15000 },
    { casa_id: "b", periodo: "2026-10-01", saldo_centavos: 30000 },
    { casa_id: "c", periodo: "2026-11-01", saldo_centavos: 45000 },
  ];

  it("solo casas en mora, de la que más debe a la que menos, con meses y contacto", () => {
    const filas = reporteMora(estados, vencidos, [
      { casa_id: "b", nombre: "Rosa Pérez", telefono: "9999-0000" },
    ]);
    expect(filas.map((f) => f.codigo)).toEqual(["B-12", "B-2"]);
    expect(filas[0]).toMatchObject({
      contacto: "Rosa Pérez",
      mesesVencidos: 2,
      desde: "2026-10-01",
      vencidoCentavos: 90000,
    });
    expect(filas[1]).toMatchObject({ contacto: "", mesesVencidos: 1 });
  });

  it("la hoja de Excel lleva los montos en lempiras", () => {
    const hoja = hojaMora(reporteMora(estados, vencidos, []));
    expect(hoja.filas[0]?.slice(5)).toEqual([900, 1350, 0]);
  });
});

describe("resumirPagos", () => {
  const base: PagoParaReporte = {
    id: "1",
    codigo_casa: "B-14",
    monto_centavos: 45000,
    metodo: "transferencia",
    estado: "aprobado",
    referencia: "B14-2026-12",
    enviado_en: "2026-12-05T15:00:00Z",
    revisado_en: null,
    verificado_banco_en: "2026-12-06T15:00:00Z",
    numero_recibo: null,
  };
  const pagos: PagoParaReporte[] = [
    base,
    { ...base, id: "2", verificado_banco_en: null },
    {
      ...base,
      id: "3",
      metodo: "efectivo_oficina",
      monto_centavos: 90000,
      numero_recibo: 7,
      verificado_banco_en: null,
    },
    { ...base, id: "4", estado: "en_revision", verificado_banco_en: null },
    { ...base, id: "5", estado: "anulado", verificado_banco_en: null },
  ];

  it("suma solo lo aprobado, por método, y separa lo verificado con el banco", () => {
    const resumen = resumirPagos(pagos);
    expect(resumen).toMatchObject({
      cantidad: 3,
      centavos: 180000,
      enRevision: 1,
      anulados: 1,
      rechazados: 0,
    });
    expect(resumen.porMetodo).toEqual([
      {
        metodo: "transferencia",
        cantidad: 2,
        centavos: 90000,
        verificadas: 1,
        verificadasCentavos: 45000,
      },
      {
        metodo: "efectivo_oficina",
        cantidad: 1,
        centavos: 90000,
        verificadas: 0,
        verificadasCentavos: 0,
      },
    ]);
  });

  it("las hojas dicen el respaldo del banco y el total", () => {
    const hoja = hojaPagos(pagos);
    expect(hoja.filas.map((f) => f[7])).toEqual([
      "Verificado 6 dic 2026",
      "Sin verificar",
      "No aplica",
      "Sin verificar",
      "Sin verificar",
    ]);
    const resumen = hojaResumenPagos(resumirPagos(pagos), "2026-12-01", "2026-12-31");
    expect(resumen.filas.find((f) => f[0] === "Total aprobado")).toEqual([
      "Total aprobado",
      3,
      1800,
      null,
      null,
    ]);
  });
});

describe("descuentos y cuadre", () => {
  it("totales por regla", () => {
    const d = { concepto: "Cuota", periodo: "2026-12-01", aplicado_en: "2026-12-02T00:00:00Z" };
    expect(
      resumirDescuentos([
        { ...d, regla: "Tercera edad", codigo_casa: "A-01", monto_centavos: 15000 },
        { ...d, regla: "Tercera edad", codigo_casa: "A-01", monto_centavos: 15000 },
        { ...d, regla: "Pronto pago", codigo_casa: "B-14", monto_centavos: 5000 },
      ]),
    ).toEqual([
      { regla: "Tercera edad", cargos: 2, casas: 1, centavos: 30000 },
      { regla: "Pronto pago", cargos: 1, casas: 1, centavos: 5000 },
    ]);
  });

  it("filas del cuadre", () => {
    const cuadre: CuadreMes = {
      periodo: "2026-10-01",
      cargos: {
        casas: 3,
        cargado_centavos: 135000,
        descontado_centavos: 0,
        cobrado_centavos: 90000,
        pendiente_centavos: 45000,
        casas_al_dia: 2,
      },
      pagos_recibidos: {
        transferencias: 1,
        transferencias_centavos: 45000,
        transferencias_verificadas: 0,
        transferencias_verificadas_centavos: 0,
        efectivo: 0,
        efectivo_centavos: 0,
        total_centavos: 45000,
      },
      pagos_anulados: 0,
      recibos_emitidos: 0,
      depositos_sin_pago: 0,
    };
    const filas = filasCuadre(cuadre);
    expect(filas.find((f) => f.concepto === "Cargado")).toEqual({
      concepto: "Cargado",
      valor: 135000,
      monto: true,
    });
    expect(filas).toHaveLength(16);
  });

  it("nombre del archivo", () => {
    expect(nombreArchivo("pagos", "2026-12-01", "2026-12-31")).toBe(
      "las-colinas-pagos-2026-12-01-a-2026-12-31.xlsx",
    );
    expect(nombreArchivo("mora")).toBe("las-colinas-mora.xlsx");
  });
});
