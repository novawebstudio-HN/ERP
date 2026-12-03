/**
 * Lee el extracto de movimientos que el BAC deja descargar desde la banca en
 * línea. Portado de Sistema-Pagos (`src/bank/bac-csv.ts` y
 * `docs/EXTRACTO_BANCARIO.md`), adaptado al navegador: recibe los bytes del
 * archivo y no usa nada de Node.
 *
 * Es el único origen con el que se verifica una transferencia: el comprobante
 * dice lo que el vecino quiso mandar; el extracto dice lo que el banco recibió.
 *
 * El archivo no es un CSV de una sola tabla. Trae tres secciones pegadas, con
 * distinta cantidad de columnas cada una:
 *
 * 1. la cabecera de la cuenta (17 columnas), que dice a qué cuenta pertenece;
 * 2. `Detalle de Estado Bancario` (7 columnas), los movimientos;
 * 3. los totales por código de transacción (5 columnas).
 *
 * La base de datos vuelve a revisar la cadena de saldos al importar
 * (public.importar_extracto): esta revisión es para avisar antes de subir.
 */

export type MotivoExtractoInvalido =
  | "archivo_vacio"
  | "sin_cabecera_de_cuenta"
  | "sin_detalle_de_movimientos"
  | "fila_incompleta"
  | "fecha_invalida"
  | "monto_invalido"
  | "movimientos_repetidos"
  | "balance_no_cuadra";

/** El motivo va en el código, no en el texto: así la pantalla decide qué decir. */
export class ExtractoInvalidoError extends Error {
  readonly motivo: MotivoExtractoInvalido;

  constructor(motivo: MotivoExtractoInvalido, detalle?: string) {
    super(detalle ? `${motivo}: ${detalle}` : motivo);
    this.name = "ExtractoInvalidoError";
    this.motivo = motivo;
  }
}

export interface CuentaDelExtracto {
  numeroCliente: string;
  titular: string;
  /** Columna `Producto`: el número de cuenta al que pertenece el extracto. */
  cuenta: string;
  moneda: string;
  saldoInicialCentavos: number;
}

export interface MovimientoDelExtracto {
  /** `AAAA-MM-DD`. */
  fecha: string;
  referencia: string;
  /** `TF`, `CP`, `D5`, `AT`, `KS`... Informativo: no se filtra por él. */
  codigo: string;
  /** El banco la recorta a treinta caracteres, así que suele venir cortada. */
  descripcion: string;
  debitoCentavos: number;
  creditoCentavos: number;
  balanceCentavos: number;
}

export interface Extracto {
  cuenta: CuentaDelExtracto;
  movimientos: MovimientoDelExtracto[];
}

/** El BAC lo descarga en Windows-1252; una copia guardada desde Excel puede venir en UTF-8. */
function decodificar(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Sin tildes, en mayúsculas y con un solo espacio: para comparar encabezados. */
function normalizado(valor: string): string {
  return valor.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase().replace(/\s+/g, " ");
}

/** Separa una línea en campos respetando las comillas dobles. */
export function campos(linea: string, separador = ","): string[] {
  const salida: string[] = [];
  let actual = "";
  let entreComillas = false;
  for (let i = 0; i < linea.length; i += 1) {
    const caracter = linea[i];
    if (caracter === '"') {
      if (entreComillas && linea[i + 1] === '"') {
        actual += '"';
        i += 1;
      } else {
        entreComillas = !entreComillas;
      }
    } else if (caracter === separador && !entreComillas) {
      salida.push(actual);
      actual = "";
    } else {
      actual += caracter;
    }
  }
  salida.push(actual);
  return salida;
}

const COLUMNAS_MOVIMIENTO = 7;

/**
 * Las tres primeras columnas y las tres últimas son fijas; lo que sobra en el
 * medio es descripción que traía comas sin entrecomillar.
 */
function columnasDelMovimiento(linea: string): string[] {
  const partes = campos(linea);
  if (partes.length < COLUMNAS_MOVIMIENTO) {
    throw new ExtractoInvalidoError("fila_incompleta", `${partes.length} columnas`);
  }
  if (partes.length === COLUMNAS_MOVIMIENTO) return partes;
  return [
    ...partes.slice(0, 3),
    partes.slice(3, partes.length - 3).join(","),
    ...partes.slice(partes.length - 3),
  ];
}

const MONTO = /^(-)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/;

/** A centavos enteros sin pasar por coma flotante (150.00 → 15000, nunca 14999). */
function aCentavos(valor: string): number {
  const encontrado = MONTO.exec(valor.trim());
  if (!encontrado) throw new ExtractoInvalidoError("monto_invalido");
  const [, signo, entero = "", decimales = ""] = encontrado;
  const centavos = Number(entero.replace(/,/g, "")) * 100 + Number(decimales.padEnd(2, "0"));
  return signo ? -centavos : centavos;
}

const FECHA = /^(\d{2})\/(\d{2})\/(\d{4})$/;

function aFechaIso(valor: string): string {
  const encontrado = FECHA.exec(valor.trim());
  if (!encontrado) throw new ExtractoInvalidoError("fecha_invalida");
  const [, dia, mes, anio] = encontrado;
  const fecha = new Date(`${anio}-${mes}-${dia}T00:00:00.000Z`);
  if (
    Number.isNaN(fecha.getTime()) ||
    fecha.getUTCDate() !== Number(dia) ||
    fecha.getUTCMonth() + 1 !== Number(mes)
  ) {
    throw new ExtractoInvalidoError("fecha_invalida");
  }
  return `${anio}-${mes}-${dia}`;
}

const CABECERA_CUENTA = "NUMERO DE CLIENTES";
const CABECERA_DETALLE = "FECHA DE TRANSACCION";
const CABECERA_TOTALES = "CODIGO TRANSACCION TOTALES";

export function leerExtractoBac(bytes: Uint8Array): Extracto {
  const lineas = decodificar(bytes).split(/\r?\n/);
  if (lineas.every((linea) => linea.trim() === "")) {
    throw new ExtractoInvalidoError("archivo_vacio");
  }

  const indiceCuenta = lineas.findIndex(
    (linea) => normalizado(campos(linea)[0] ?? "") === CABECERA_CUENTA,
  );
  const filaCuenta = indiceCuenta === -1 ? undefined : campos(lineas[indiceCuenta + 1] ?? "");
  const [numeroCliente, titular, numeroCuenta, moneda, saldoInicial] = filaCuenta ?? [];
  if (
    numeroCliente === undefined ||
    titular === undefined ||
    numeroCuenta === undefined ||
    moneda === undefined ||
    saldoInicial === undefined
  ) {
    throw new ExtractoInvalidoError("sin_cabecera_de_cuenta");
  }

  const cuenta: CuentaDelExtracto = {
    numeroCliente: numeroCliente.trim(),
    titular: titular.trim(),
    cuenta: numeroCuenta.trim(),
    moneda: moneda.trim(),
    saldoInicialCentavos: aCentavos(saldoInicial),
  };

  const indiceDetalle = lineas.findIndex(
    (linea) => normalizado(campos(linea)[0] ?? "") === CABECERA_DETALLE,
  );
  if (indiceDetalle === -1) throw new ExtractoInvalidoError("sin_detalle_de_movimientos");

  const movimientos: MovimientoDelExtracto[] = [];
  for (const linea of lineas.slice(indiceDetalle + 1)) {
    if (linea.trim() === "") continue;
    const primera = normalizado(campos(linea)[0] ?? "");
    if (primera === CABECERA_TOTALES) break;
    if (!FECHA.test(primera)) continue;

    const [
      fecha = "",
      referencia = "",
      codigo = "",
      descripcion = "",
      debito = "",
      credito = "",
      balance = "",
    ] = columnasDelMovimiento(linea);
    movimientos.push({
      fecha: aFechaIso(fecha),
      referencia: referencia.trim(),
      codigo: codigo.trim().toUpperCase(),
      descripcion: descripcion.trim(),
      debitoCentavos: aCentavos(debito),
      creditoCentavos: aCentavos(credito),
      balanceCentavos: aCentavos(balance),
    });
  }

  // El balance corriente vuelve irrepetible a cada fila: si dos filas son
  // idénticas, el archivo está mal armado.
  const claves = new Set(movimientos.map((m) => JSON.stringify(m)));
  if (claves.size !== movimientos.length) throw new ExtractoInvalidoError("movimientos_repetidos");

  comprobarBalanceCorriente(cuenta.saldoInicialCentavos, movimientos);
  return { cuenta, movimientos };
}

/**
 * El balance de cada fila es el saldo después de esa transacción: el archivo
 * forma una cadena que arranca en el `Saldo Inicial`. Comprobarla ataja una
 * coma sin comillas que corre las columnas (un monto plausible y equivocado) y
 * un archivo editado a mano para hacer pasar un depósito que no existió.
 */
function comprobarBalanceCorriente(
  saldoInicialCentavos: number,
  movimientos: readonly MovimientoDelExtracto[],
): void {
  let saldo = saldoInicialCentavos;
  for (const movimiento of movimientos) {
    saldo = saldo - movimiento.debitoCentavos + movimiento.creditoCentavos;
    if (saldo !== movimiento.balanceCentavos) throw new ExtractoInvalidoError("balance_no_cuadra");
  }
}

/** Últimos cuatro dígitos de la cuenta del extracto. */
export function ultimos4DeLaCuenta(extracto: Extracto): string {
  return extracto.cuenta.cuenta.replace(/\D/g, "").slice(-4);
}

/** Solo lo que entró a la cuenta (crédito mayor que cero, sin filtrar por código). */
export function depositosRecibidos(extracto: Extracto): MovimientoDelExtracto[] {
  return extracto.movimientos.filter((m) => m.creditoCentavos > 0);
}

/** SHA-256 del archivo entero, en hexadecimal: el mismo archivo no se importa dos veces. */
export async function huellaDelArchivo(bytes: Uint8Array): Promise<string> {
  const copia = new Uint8Array(bytes);
  const resumen = await crypto.subtle.digest("SHA-256", copia);
  return Array.from(new Uint8Array(resumen), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Lo que recibe public.importar_extracto(). */
export function movimientosParaImportar(extracto: Extracto) {
  return extracto.movimientos.map((m) => ({
    fecha: m.fecha,
    referencia: m.referencia,
    codigo: m.codigo,
    descripcion: m.descripcion,
    debito_centavos: m.debitoCentavos,
    credito_centavos: m.creditoCentavos,
    balance_centavos: m.balanceCentavos,
  }));
}

/** Texto para la persona según el motivo del rechazo. */
export function mensajeExtractoInvalido(motivo: MotivoExtractoInvalido): string {
  switch (motivo) {
    case "balance_no_cuadra":
      return "Ese archivo no cuadra: los saldos no suman. Descárgalo de nuevo del banco sin modificarlo.";
    case "movimientos_repetidos":
      return "El archivo trae filas repetidas. Descárgalo de nuevo del banco sin modificarlo.";
    case "archivo_vacio":
      return "El archivo está vacío.";
    case "fecha_invalida":
    case "monto_invalido":
    case "fila_incompleta":
      return "El archivo trae una fila que no se entiende. Descárgalo de nuevo del banco sin modificarlo.";
    default:
      return "Ese archivo no parece un extracto del BAC. Descárgalo desde la banca en línea en formato CSV.";
  }
}
