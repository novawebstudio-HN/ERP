/**
 * Un extracto del BAC con la estructura calcada de un archivo real y **todos
 * los valores inventados** (portado de Sistema-Pagos,
 * tests/fixtures/extracto-bac.ts). Lo usan las pruebas unitarias y las e2e.
 *
 * Este repositorio es público: ninguna cuenta, nombre, referencia o monto de
 * aquí corresponde a una persona. Lo que se conserva del original es la forma:
 *
 * - tres secciones en un mismo archivo (cabecera, detalle, totales);
 * - separador `, ` con un espacio después de cada coma y al final de la línea;
 * - fin de línea CRLF y codificación Windows-1252;
 * - la descripción recortada y rellenada a treinta caracteres exactos;
 * - fechas `dd/mm/aaaa` y montos con punto decimal, sin separador de miles;
 * - el balance de cada fila encadenado con el `Saldo Inicial` de la cabecera.
 */

const ANCHO_DESCRIPCION = 30;

export interface FilaExtracto {
  fecha: string;
  referencia: string;
  codigo: string;
  descripcion: string;
  debito: string;
  credito: string;
  /** Solo para probar un archivo que no cuadra: normalmente se calcula. */
  balance?: string;
}

export const CREDITOS = [
  {
    fecha: "02/09/2026",
    referencia: "412000001",
    codigo: "TF",
    descripcion: "TEF DE:VECINA DE PRUEBA UNO",
    debito: "0.00",
    credito: "450.00",
  },
  {
    fecha: "03/09/2026",
    referencia: "406000002",
    codigo: "TF",
    descripcion: "DEP.RAPIBAC 018925",
    debito: "0.00",
    credito: "450.00",
  },
  {
    fecha: "04/09/2026",
    referencia: "412000003",
    codigo: "D5",
    descripcion: "DEPOSITO VECINO DE PRUEBA DOS",
    debito: "0.00",
    credito: "900.00",
  },
] as const satisfies readonly FilaExtracto[];

export const DEBITOS = [
  {
    fecha: "05/09/2026",
    referencia: "000000004",
    codigo: "CP",
    descripcion: "SUPERMERCADO DE PRUEBA",
    debito: "250.00",
    credito: "0.00",
  },
  {
    fecha: "06/09/2026",
    referencia: "000000005",
    codigo: "AT",
    descripcion: "Retiro en ATM BAC 12",
    debito: "500.00",
    credito: "0.00",
  },
] as const satisfies readonly FilaExtracto[];

export const MOVIMIENTOS: FilaExtracto[] = [
  CREDITOS[0],
  CREDITOS[1],
  DEBITOS[0],
  CREDITOS[2],
  DEBITOS[1],
];

function centavos(valor: string): number {
  const [entero, decimales = ""] = valor.replace(/[",]/g, "").split(".");
  return Number(entero) * 100 + Number(decimales.padEnd(2, "0"));
}

function lempiras(valorEnCentavos: number): string {
  const signo = valorEnCentavos < 0 ? "-" : "";
  const absoluto = Math.abs(valorEnCentavos);
  return `${signo}${Math.floor(absoluto / 100)}.${String(absoluto % 100).padStart(2, "0")}`;
}

function fila(f: FilaExtracto, balance: string): string {
  const descripcion = f.descripcion.slice(0, ANCHO_DESCRIPCION).padEnd(ANCHO_DESCRIPCION, " ");
  return `${f.fecha}, ${f.referencia}, ${f.codigo}, ${descripcion}, ${f.debito}, ${f.credito}, ${balance} `;
}

export interface OpcionesExtracto {
  cuenta?: string;
  saldoInicial?: string;
  movimientos?: FilaExtracto[];
  sinTotales?: boolean;
  sinDetalle?: boolean;
}

/** El texto del extracto, antes de codificarlo. */
export function textoExtracto(opciones: OpcionesExtracto = {}): string {
  const movimientos = opciones.movimientos ?? MOVIMIENTOS;
  const saldoInicial = opciones.saldoInicial ?? "1000.00";
  const lineas = [
    "Número de Clientes, Nombre, Producto, Moneda, Saldo Inicial, Saldo en Libros, Retenidos y Diferidos, Saldo Disponible, Fecha, STBGAV, STBUNC, Mensaje1, Mensaje2, Mensaje3, Mensaje4, Mensaje5, Mensaje6 ",
    `1234567, TITULAR DE PRUEBA, ${opciones.cuenta ?? "900112233"}, HNL, ${saldoInicial}, 1150.00, 0.00, 1150.00, 16/09/2026, 1150.00, 0.00, , , , , ,  `,
    "",
    "Detalle de Estado Bancario",
  ];

  if (!opciones.sinDetalle) {
    let saldo = centavos(saldoInicial);
    lineas.push(
      "Fecha de Transacción, Referencia de Transacción, Código de Transacción, Descripción de Transacción, Débito de Transacción, Crédito de Transacción, Balance de Transacción ",
      ...movimientos.map((movimiento) => {
        saldo = saldo - centavos(movimiento.debito) + centavos(movimiento.credito);
        return fila(movimiento, movimiento.balance ?? lempiras(saldo));
      }),
    );
  }

  if (!opciones.sinTotales) {
    lineas.push(
      "Código Transacción Totales , Cantidad Débitos Totales, Montos Débitos Totales, Cantidad Créditos Totales, Montos Créditos Totales ",
      "TF, 0, 0.00, 2, 900.00 ",
      "CP, 1, 250.00, 0, 0.00 ",
    );
  }
  return lineas.join("\r\n");
}

/** El archivo como lo descarga el banco: Windows-1252 (aquí basta Latin-1). */
export function extractoBac(opciones: OpcionesExtracto = {}): Uint8Array {
  const texto = textoExtracto(opciones);
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i += 1) bytes[i] = texto.charCodeAt(i) & 0xff;
  return bytes;
}
