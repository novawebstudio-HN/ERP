/**
 * DATOS DE DEMOSTRACIÓN — todos ficticios.
 *
 * Solo sirven para mostrar el diseño mientras no existe la base de datos.
 * Los nombres usan apellidos como "Ejemplo" o "Prueba" para que nadie los
 * confunda con datos reales. Se eliminan cuando las pantallas lean de Supabase.
 * Montos en centavos de lempira (enteros).
 */

export const CENTAVOS_TREN_ASEO = 15_000; // L 150.00 (provisional)
export const CENTAVOS_CUOTA_PATRONATO = 30_000; // L 300.00 (provisional)

export type EstadoCasa = "al_dia" | "en_mora";

export interface CasaDemo {
  codigo: string;
  bloque: string;
  contacto: string;
  estado: EstadoCasa;
  /** Lo que debe la casa (0 si está al día). */
  saldoCentavos: number;
  mesesPendientes: number;
  placas: string[];
  ultimoPago: string | null;
}

export const casasDemo: CasaDemo[] = [
  {
    codigo: "A-01",
    bloque: "A",
    contacto: "Luis Ejemplo",
    estado: "al_dia",
    saldoCentavos: 0,
    mesesPendientes: 0,
    placas: ["PDA 1021"],
    ultimoPago: "2026-12-01",
  },
  {
    codigo: "A-02",
    bloque: "A",
    contacto: "Rosa Prueba",
    estado: "al_dia",
    saldoCentavos: 0,
    mesesPendientes: 0,
    placas: [],
    ultimoPago: "2026-11-28",
  },
  {
    codigo: "A-03",
    bloque: "A",
    contacto: "Jorge Demo",
    estado: "en_mora",
    saldoCentavos: 135_000,
    mesesPendientes: 3,
    placas: ["PDB 3310"],
    ultimoPago: "2026-08-30",
  },
  {
    codigo: "A-04",
    bloque: "A",
    contacto: "Carmen Ejemplo",
    estado: "al_dia",
    saldoCentavos: 0,
    mesesPendientes: 0,
    placas: ["PDC 4471", "PDC 4472"],
    ultimoPago: "2026-12-02",
  },
  {
    codigo: "A-05",
    bloque: "A",
    contacto: "Pedro Prueba",
    estado: "al_dia",
    saldoCentavos: 0,
    mesesPendientes: 0,
    placas: [],
    ultimoPago: "2026-11-30",
  },
  {
    codigo: "A-06",
    bloque: "A",
    contacto: "Elena Demo",
    estado: "en_mora",
    saldoCentavos: 45_000,
    mesesPendientes: 1,
    placas: ["PDE 6012"],
    ultimoPago: "2026-10-29",
  },
  {
    codigo: "B-10",
    bloque: "B",
    contacto: "Mario Ejemplo",
    estado: "al_dia",
    saldoCentavos: 0,
    mesesPendientes: 0,
    placas: ["PDF 1088"],
    ultimoPago: "2026-12-01",
  },
  {
    codigo: "B-11",
    bloque: "B",
    contacto: "Sofía Prueba",
    estado: "al_dia",
    saldoCentavos: 0,
    mesesPendientes: 0,
    placas: [],
    ultimoPago: "2026-11-27",
  },
  {
    codigo: "B-12",
    bloque: "B",
    contacto: "Raúl Demo",
    estado: "en_mora",
    saldoCentavos: 90_000,
    mesesPendientes: 2,
    placas: ["PDG 2290"],
    ultimoPago: "2026-09-30",
  },
  {
    codigo: "B-13",
    bloque: "B",
    contacto: "Lucía Ejemplo",
    estado: "al_dia",
    saldoCentavos: 0,
    mesesPendientes: 0,
    placas: ["PDH 1313"],
    ultimoPago: "2026-12-02",
  },
  {
    codigo: "B-14",
    bloque: "B",
    contacto: "Ana Ejemplo",
    estado: "al_dia",
    saldoCentavos: 0,
    mesesPendientes: 0,
    placas: ["PDJ 1414"],
    ultimoPago: "2026-11-05",
  },
  {
    codigo: "B-15",
    bloque: "B",
    contacto: "Tomás Prueba",
    estado: "al_dia",
    saldoCentavos: 0,
    mesesPendientes: 0,
    placas: [],
    ultimoPago: "2026-11-29",
  },
];

// ---------------------------------------------------------------- Residente

export const residenteDemo = {
  nombre: "Ana Ejemplo",
  casa: "B-14",
  referenciaSugerida: "B14-2026-12",
};

export type EstadoCargo = "pendiente" | "pagado" | "en_revision";

export interface CargoDemo {
  concepto: string;
  periodo: string;
  montoCentavos: number;
  vence: string;
  estado: EstadoCargo;
}

export const cargosMesDemo: CargoDemo[] = [
  {
    concepto: "Tren de aseo",
    periodo: "2026-12-01",
    montoCentavos: CENTAVOS_TREN_ASEO,
    vence: "2026-12-10",
    estado: "en_revision",
  },
  {
    concepto: "Cuota del patronato",
    periodo: "2026-12-01",
    montoCentavos: CENTAVOS_CUOTA_PATRONATO,
    vence: "2026-12-10",
    estado: "pendiente",
  },
];

export type EstadoPago = "en_revision" | "aprobado" | "rechazado";
export type MetodoPago = "transferencia" | "efectivo_oficina";

export interface PagoDemo {
  id: string;
  fecha: string;
  montoCentavos: number;
  metodo: MetodoPago;
  referencia: string;
  estado: EstadoPago;
  detalle?: string;
}

export const historialPagosDemo: PagoDemo[] = [
  {
    id: "p-5",
    fecha: "2026-12-02T15:20:00-06:00",
    montoCentavos: 15_000,
    metodo: "transferencia",
    referencia: "B14-2026-12",
    estado: "en_revision",
  },
  {
    id: "p-4",
    fecha: "2026-11-05T10:05:00-06:00",
    montoCentavos: 45_000,
    metodo: "transferencia",
    referencia: "B14-2026-11",
    estado: "aprobado",
  },
  {
    id: "p-3",
    fecha: "2026-10-08T09:40:00-06:00",
    montoCentavos: 45_000,
    metodo: "efectivo_oficina",
    referencia: "Recibo 000123",
    estado: "aprobado",
  },
  {
    id: "p-2",
    fecha: "2026-09-04T18:12:00-06:00",
    montoCentavos: 45_000,
    metodo: "transferencia",
    referencia: "B14-2026-09",
    estado: "rechazado",
    detalle: "La foto del comprobante no se lee. Se volvió a enviar.",
  },
  {
    id: "p-1",
    fecha: "2026-09-05T08:30:00-06:00",
    montoCentavos: 45_000,
    metodo: "transferencia",
    referencia: "B14-2026-09",
    estado: "aprobado",
  },
];

export const nombreMetodo: Record<MetodoPago, string> = {
  transferencia: "Transferencia",
  efectivo_oficina: "Efectivo en oficina",
};

export interface PaseDemo {
  id: string;
  visitante: string;
  placa: string | null;
  desde: string;
  hasta: string;
  usoUnico: boolean;
}

export const pasesActivosDemo: PaseDemo[] = [
  {
    id: "pase-101",
    visitante: "Carlos Prueba",
    placa: "PDK 7781",
    desde: "2026-12-03T14:00:00-06:00",
    hasta: "2026-12-03T20:00:00-06:00",
    usoUnico: true,
  },
  {
    id: "pase-102",
    visitante: "Técnico de internet (Demo)",
    placa: null,
    desde: "2026-12-04T08:00:00-06:00",
    hasta: "2026-12-04T12:00:00-06:00",
    usoUnico: true,
  },
];

/** Datos ficticios de la cuenta del patronato (los reales están pendientes). */
export const cuentaBancariaDemo = {
  banco: "BAC Credomatic",
  titular: "Patronato Colonia Las Colinas (DEMO)",
  numero: "000-000000-0",
  tipo: "Cuenta de ahorro en lempiras",
};

// ---------------------------------------------------------------- Garita

export interface VisitaEsperadaDemo {
  id: string;
  visitante: string;
  casa: string;
  placa: string | null;
  horario: string;
  estado: "esperado" | "adentro";
}

export const visitasEsperadasDemo: VisitaEsperadaDemo[] = [
  {
    id: "v-1",
    visitante: "Carlos Prueba",
    casa: "B-14",
    placa: "PDK 7781",
    horario: "2:00 p. m. – 8:00 p. m.",
    estado: "esperado",
  },
  {
    id: "v-2",
    visitante: "Daniela Demo",
    casa: "A-04",
    placa: "PDL 5530",
    horario: "Todo el día",
    estado: "adentro",
  },
  {
    id: "v-3",
    visitante: "Repartidor (Demo)",
    casa: "B-10",
    placa: null,
    horario: "10:00 a. m. – 1:00 p. m.",
    estado: "esperado",
  },
  {
    id: "v-4",
    visitante: "Gabriel Ejemplo",
    casa: "A-01",
    placa: "PDM 9001",
    horario: "6:00 p. m. – 11:00 p. m.",
    estado: "esperado",
  },
];

export const lecturaQrDemo = {
  visitante: "Carlos Prueba",
  casa: "B-14",
  placa: "PDK 7781",
  hasta: "2026-12-03T20:00:00-06:00",
  usoUnico: true,
};

// ---------------------------------------------------------------- Administración

export interface TransferenciaPorRevisarDemo {
  id: string;
  casa: string;
  enviadaPor: string;
  fecha: string;
  montoCentavos: number;
  referencia: string;
  /** Sugerencia del extracto del BAC; "recibido no es verificado". */
  coincidenciaBanco: "encontrada" | "no_encontrada";
}

export const transferenciasPorRevisarDemo: TransferenciaPorRevisarDemo[] = [
  {
    id: "t-1",
    casa: "B-14",
    enviadaPor: "Ana Ejemplo",
    fecha: "2026-12-02T15:20:00-06:00",
    montoCentavos: 15_000,
    referencia: "B14-2026-12",
    coincidenciaBanco: "encontrada",
  },
  {
    id: "t-2",
    casa: "A-03",
    enviadaPor: "Jorge Demo",
    fecha: "2026-12-02T19:45:00-06:00",
    montoCentavos: 45_000,
    referencia: "A03-2026-09",
    coincidenciaBanco: "no_encontrada",
  },
  {
    id: "t-3",
    casa: "B-12",
    enviadaPor: "Raúl Demo",
    fecha: "2026-12-03T07:10:00-06:00",
    montoCentavos: 90_000,
    referencia: "B12-2026-10",
    coincidenciaBanco: "encontrada",
  },
];

export const recaudadoMesDemoCentavos = 2_925_000; // L 29,250.00
