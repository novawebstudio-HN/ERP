/**
 * Reportes de la administración y la Junta: mora por casa, pagos por periodo y
 * método, descuentos aplicados y cuadre del mes. Aquí solo se ordenan y suman
 * los datos que ya trae la base (con sus permisos); también se arman las hojas
 * para exportar a Excel.
 *
 * Los montos siguen en centavos hasta el último momento: en Excel se escriben
 * en lempiras (número con dos decimales) para que se puedan sumar.
 */
import type { Hoja } from "./excel";
import { formatearFecha, formatearPeriodo } from "./formato";
import { NOMBRE_METODO } from "./cobros";

const aLempiras = (centavos: number) => Math.round(centavos) / 100;

/** "2026-12-01" → primer y último día del mes ("2026-12-01", "2026-12-31"). */
export function diasDelMes(periodo: string): { desde: string; hasta: string } {
  const [anio = 0, mes = 1] = periodo.split("-").map(Number);
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const mm = String(mes).padStart(2, "0");
  return { desde: `${anio}-${mm}-01`, hasta: `${anio}-${mm}-${String(ultimo).padStart(2, "0")}` };
}

/** Inicio (incluido) y fin (excluido) de un rango de fechas en hora de Honduras, en ISO. */
export function rangoEnHonduras(desde: string, hasta: string): { inicio: string; fin: string } {
  const fin = new Date(`${hasta}T00:00:00-06:00`);
  fin.setUTCDate(fin.getUTCDate() + 1);
  return { inicio: new Date(`${desde}T00:00:00-06:00`).toISOString(), fin: fin.toISOString() };
}

/** Los últimos `cantidad` meses (incluido el actual), del más reciente al más viejo. */
export function mesesRecientes(mesActual: string, cantidad: number): string[] {
  const [anio = 0, mes = 1] = mesActual.split("-").map(Number);
  return Array.from({ length: cantidad }, (_, i) => {
    const fecha = new Date(Date.UTC(anio, mes - 1 - i, 1));
    return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, "0")}-01`;
  });
}

// -----------------------------------------------------------------------------
// Mora por casa
// -----------------------------------------------------------------------------
export interface EstadoParaMora {
  casa_id: string | null;
  codigo: string | null;
  pendiente_centavos: number | null;
  vencido_centavos: number | null;
  saldo_a_favor_centavos: number | null;
  en_mora: boolean | null;
}

export interface CargoVencido {
  casa_id: string | null;
  periodo: string | null;
  saldo_centavos: number | null;
}

export interface Contacto {
  casa_id: string;
  nombre: string;
  telefono: string | null;
}

export interface FilaMora {
  casaId: string;
  codigo: string;
  contacto: string;
  telefono: string;
  mesesVencidos: number;
  /** Periodo ("AAAA-MM-01") del cargo vencido más viejo. */
  desde: string | null;
  vencidoCentavos: number;
  pendienteCentavos: number;
  aFavorCentavos: number;
}

/** Casas en mora, de la que más debe a la que menos. */
export function reporteMora(
  estados: readonly EstadoParaMora[],
  vencidos: readonly CargoVencido[],
  contactos: readonly Contacto[],
): FilaMora[] {
  const periodos = new Map<string, Set<string>>();
  for (const v of vencidos) {
    if (!v.casa_id || !v.periodo || !v.saldo_centavos) continue;
    const conjunto = periodos.get(v.casa_id) ?? new Set<string>();
    conjunto.add(v.periodo);
    periodos.set(v.casa_id, conjunto);
  }
  const contactoDe = new Map(contactos.map((c) => [c.casa_id, c]));

  return estados
    .filter((e) => e.en_mora && e.casa_id)
    .map((e) => {
      const meses = [...(periodos.get(e.casa_id as string) ?? [])].sort();
      const contacto = contactoDe.get(e.casa_id as string);
      return {
        casaId: e.casa_id as string,
        codigo: e.codigo ?? "",
        contacto: contacto?.nombre ?? "",
        telefono: contacto?.telefono ?? "",
        mesesVencidos: meses.length,
        desde: meses[0] ?? null,
        vencidoCentavos: e.vencido_centavos ?? 0,
        pendienteCentavos: e.pendiente_centavos ?? 0,
        aFavorCentavos: e.saldo_a_favor_centavos ?? 0,
      };
    })
    .sort(
      (a, b) =>
        b.vencidoCentavos - a.vencidoCentavos ||
        a.codigo.localeCompare(b.codigo, "es", { numeric: true }),
    );
}

export function hojaMora(filas: readonly FilaMora[]): Hoja {
  return {
    nombre: "Mora por casa",
    columnas: [
      { titulo: "Casa" },
      { titulo: "Contacto principal" },
      { titulo: "Teléfono" },
      { titulo: "Meses vencidos", tipo: "numero" },
      { titulo: "Debe desde" },
      { titulo: "Vencido (L)", tipo: "monto" },
      { titulo: "Pendiente total (L)", tipo: "monto" },
      { titulo: "Saldo a favor (L)", tipo: "monto" },
    ],
    filas: filas.map((f) => [
      f.codigo,
      f.contacto,
      f.telefono,
      f.mesesVencidos,
      f.desde ? formatearPeriodo(f.desde) : "",
      aLempiras(f.vencidoCentavos),
      aLempiras(f.pendienteCentavos),
      aLempiras(f.aFavorCentavos),
    ]),
  };
}

// -----------------------------------------------------------------------------
// Pagos por periodo y método
// -----------------------------------------------------------------------------
export interface PagoParaReporte {
  id: string;
  codigo_casa: string;
  monto_centavos: number;
  metodo: string;
  estado: string;
  referencia: string | null;
  enviado_en: string;
  revisado_en: string | null;
  verificado_banco_en: string | null;
  numero_recibo: number | null;
}

export interface TotalMetodo {
  metodo: string;
  cantidad: number;
  centavos: number;
  /** Solo transferencias: cuántas tiene respaldadas el extracto del banco. */
  verificadas: number;
  verificadasCentavos: number;
}

export interface ResumenPagos {
  porMetodo: TotalMetodo[];
  cantidad: number;
  centavos: number;
  enRevision: number;
  rechazados: number;
  anulados: number;
}

/** Totales de pagos aprobados por método (los demás estados solo se cuentan). */
export function resumirPagos(pagos: readonly PagoParaReporte[]): ResumenPagos {
  const porMetodo = new Map<string, TotalMetodo>();
  let cantidad = 0;
  let centavos = 0;
  for (const p of pagos) {
    if (p.estado !== "aprobado") continue;
    const total = porMetodo.get(p.metodo) ?? {
      metodo: p.metodo,
      cantidad: 0,
      centavos: 0,
      verificadas: 0,
      verificadasCentavos: 0,
    };
    total.cantidad += 1;
    total.centavos += p.monto_centavos;
    if (p.verificado_banco_en) {
      total.verificadas += 1;
      total.verificadasCentavos += p.monto_centavos;
    }
    porMetodo.set(p.metodo, total);
    cantidad += 1;
    centavos += p.monto_centavos;
  }
  const contar = (estado: string) => pagos.filter((p) => p.estado === estado).length;
  return {
    porMetodo: [...porMetodo.values()].sort((a, b) => b.centavos - a.centavos),
    cantidad,
    centavos,
    enRevision: contar("en_revision"),
    rechazados: contar("rechazado"),
    anulados: contar("anulado"),
  };
}

const ESTADO_PAGO: Record<string, string> = {
  en_revision: "En revisión",
  aprobado: "Aprobado",
  rechazado: "Rechazado",
  anulado: "Anulado",
};

export function hojaPagos(pagos: readonly PagoParaReporte[]): Hoja {
  return {
    nombre: "Pagos",
    columnas: [
      { titulo: "Fecha" },
      { titulo: "Casa" },
      { titulo: "Método" },
      { titulo: "Estado" },
      { titulo: "Monto (L)", tipo: "monto" },
      { titulo: "Referencia" },
      { titulo: "Recibo", tipo: "numero" },
      { titulo: "Respaldo del banco" },
    ],
    filas: pagos.map((p) => [
      formatearFecha(p.enviado_en),
      p.codigo_casa,
      NOMBRE_METODO[p.metodo] ?? p.metodo,
      ESTADO_PAGO[p.estado] ?? p.estado,
      aLempiras(p.monto_centavos),
      p.referencia ?? "",
      p.numero_recibo,
      p.metodo !== "transferencia"
        ? "No aplica"
        : p.verificado_banco_en
          ? `Verificado ${formatearFecha(p.verificado_banco_en)}`
          : "Sin verificar",
    ]),
  };
}

export function hojaResumenPagos(resumen: ResumenPagos, desde: string, hasta: string): Hoja {
  return {
    nombre: "Resumen por método",
    columnas: [
      { titulo: `Del ${formatearFecha(desde)} al ${formatearFecha(hasta)}` },
      { titulo: "Pagos", tipo: "numero" },
      { titulo: "Total (L)", tipo: "monto" },
      { titulo: "Verificados con el banco", tipo: "numero" },
      { titulo: "Total verificado (L)", tipo: "monto" },
    ],
    filas: [
      ...resumen.porMetodo.map((t) => [
        NOMBRE_METODO[t.metodo] ?? t.metodo,
        t.cantidad,
        aLempiras(t.centavos),
        t.metodo === "transferencia" ? t.verificadas : null,
        t.metodo === "transferencia" ? aLempiras(t.verificadasCentavos) : null,
      ]),
      ["Total aprobado", resumen.cantidad, aLempiras(resumen.centavos), null, null],
      ["En revisión", resumen.enRevision, null, null, null],
      ["Rechazados", resumen.rechazados, null, null, null],
      ["Anulados", resumen.anulados, null, null, null],
    ],
  };
}

// -----------------------------------------------------------------------------
// Descuentos aplicados
// -----------------------------------------------------------------------------
export interface DescuentoParaReporte {
  regla: string;
  codigo_casa: string;
  concepto: string;
  periodo: string;
  monto_centavos: number;
  aplicado_en: string;
}

export interface TotalRegla {
  regla: string;
  cargos: number;
  casas: number;
  centavos: number;
}

export function resumirDescuentos(descuentos: readonly DescuentoParaReporte[]): TotalRegla[] {
  const porRegla = new Map<string, { cargos: number; casas: Set<string>; centavos: number }>();
  for (const d of descuentos) {
    const total = porRegla.get(d.regla) ?? { cargos: 0, casas: new Set<string>(), centavos: 0 };
    total.cargos += 1;
    total.casas.add(d.codigo_casa);
    total.centavos += d.monto_centavos;
    porRegla.set(d.regla, total);
  }
  return [...porRegla.entries()]
    .map(([regla, t]) => ({ regla, cargos: t.cargos, casas: t.casas.size, centavos: t.centavos }))
    .sort((a, b) => b.centavos - a.centavos);
}

export function hojaDescuentos(descuentos: readonly DescuentoParaReporte[]): Hoja {
  return {
    nombre: "Descuentos",
    columnas: [
      { titulo: "Mes del cargo" },
      { titulo: "Casa" },
      { titulo: "Concepto" },
      { titulo: "Regla" },
      { titulo: "Descuento (L)", tipo: "monto" },
      { titulo: "Aplicado el" },
    ],
    filas: descuentos.map((d) => [
      formatearPeriodo(d.periodo),
      d.codigo_casa,
      d.concepto,
      d.regla,
      aLempiras(d.monto_centavos),
      formatearFecha(d.aplicado_en),
    ]),
  };
}

// -----------------------------------------------------------------------------
// Cuadre del mes (public.resumen_del_mes)
// -----------------------------------------------------------------------------
export interface CuadreMes {
  periodo: string;
  cargos: {
    casas: number;
    cargado_centavos: number;
    descontado_centavos: number;
    cobrado_centavos: number;
    pendiente_centavos: number;
    casas_al_dia: number;
  };
  pagos_recibidos: {
    transferencias: number;
    transferencias_centavos: number;
    transferencias_verificadas: number;
    transferencias_verificadas_centavos: number;
    efectivo: number;
    efectivo_centavos: number;
    total_centavos: number;
  };
  pagos_anulados: number;
  recibos_emitidos: number;
  depositos_sin_pago: number;
}

/** Filas "concepto / valor" del cuadre, para mostrar y exportar. */
export function filasCuadre(c: CuadreMes): { concepto: string; valor: number; monto: boolean }[] {
  return [
    { concepto: "Casas con cargos", valor: c.cargos.casas, monto: false },
    { concepto: "Casas al día en el mes", valor: c.cargos.casas_al_dia, monto: false },
    { concepto: "Cargado", valor: c.cargos.cargado_centavos, monto: true },
    { concepto: "Descuentos", valor: c.cargos.descontado_centavos, monto: true },
    { concepto: "Cobrado de los cargos del mes", valor: c.cargos.cobrado_centavos, monto: true },
    {
      concepto: "Pendiente de los cargos del mes",
      valor: c.cargos.pendiente_centavos,
      monto: true,
    },
    { concepto: "Transferencias recibidas", valor: c.pagos_recibidos.transferencias, monto: false },
    {
      concepto: "Monto en transferencias",
      valor: c.pagos_recibidos.transferencias_centavos,
      monto: true,
    },
    {
      concepto: "Transferencias verificadas con el banco",
      valor: c.pagos_recibidos.transferencias_verificadas,
      monto: false,
    },
    {
      concepto: "Monto verificado con el banco",
      valor: c.pagos_recibidos.transferencias_verificadas_centavos,
      monto: true,
    },
    { concepto: "Pagos en efectivo", valor: c.pagos_recibidos.efectivo, monto: false },
    { concepto: "Monto en efectivo", valor: c.pagos_recibidos.efectivo_centavos, monto: true },
    { concepto: "Total recibido", valor: c.pagos_recibidos.total_centavos, monto: true },
    { concepto: "Recibos de efectivo emitidos", valor: c.recibos_emitidos, monto: false },
    { concepto: "Pagos anulados", valor: c.pagos_anulados, monto: false },
    { concepto: "Depósitos del banco sin pago", valor: c.depositos_sin_pago, monto: false },
  ];
}

export function hojaCuadre(c: CuadreMes, cerrado: boolean): Hoja {
  return {
    nombre: `Cuadre ${formatearPeriodo(c.periodo)}`,
    columnas: [
      { titulo: cerrado ? "Mes cerrado" : "Mes abierto (puede cambiar)" },
      { titulo: "Valor" },
    ],
    filas: filasCuadre(c).map((f) => [f.concepto, f.monto ? aLempiras(f.valor) : f.valor]),
  };
}

/** Nombre del archivo: "las-colinas-pagos-2026-12-01-a-2026-12-31.xlsx". */
export function nombreArchivo(tema: string, desde?: string, hasta?: string): string {
  const rango = desde && hasta ? `-${desde}-a-${hasta}` : desde ? `-${desde}` : "";
  return `las-colinas-${tema}${rango}.xlsx`;
}
