/**
 * Lo que la garita guarda en el celular (IndexedDB, con Dexie) para trabajar
 * sin internet:
 *
 * - eventos:    entradas y salidas registradas. Se quedan "pendientes" hasta
 *               que se envían; nunca se pierden si se cae la conexión.
 * - revocados:  pases que ya no valen.
 * - usados:     pases de un solo uso que ya entraron.
 * - esperados:  visitas con pase para hoy.
 * - directorio: casas, contacto principal y placas (sin montos ni teléfonos).
 * - ajustes:    claves públicas para verificar la firma y la última sincronización.
 *
 * El servidor revisa todo al recibirlo: si dos celulares sin conexión dejaron
 * entrar el mismo pase de un solo uso, ambos eventos quedan para revisión.
 */
import Dexie, { type Table } from "dexie";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BaseDeDatos } from "@/lib/supabase/tipos";
import {
  evaluarPase,
  leerClavesPublicas,
  verificarFirma,
  type Decision,
  type Pase,
  type ResultadoFirma,
} from "./pase";

export type Direccion = "entrada" | "salida";

export interface EventoGarita {
  /** Lo genera el celular: si el envío se repite, el servidor no lo duplica. */
  id: string;
  guardia_id: string;
  pase_id: string | null;
  casa_id: string;
  codigo_casa: string;
  /** Visita o residente, para mostrarlo en la lista. */
  descripcion: string;
  uso_unico: boolean;
  direccion: Direccion;
  ocurrido_en: string;
  sin_conexion: boolean;
  nota: string | null;
  estado: "pendiente" | "enviado";
  error?: string;
}

export interface PaseEsperado {
  jti: string;
  casa_id: string;
  codigo_casa: string;
  nombre_visita: string | null;
  placa: string | null;
  valido_desde: string;
  valido_hasta: string;
  uso_unico: boolean;
}

export interface CasaGarita {
  casa_id: string;
  codigo: string;
  bloque: string | null;
  estado: string;
  contacto_principal: string | null;
  placas: string[];
}

interface Ajuste {
  clave: "claves_publicas" | "ultima_sincronizacion";
  valor: unknown;
}

export class BaseGarita extends Dexie {
  eventos!: Table<EventoGarita, string>;
  revocados!: Table<{ jti: string }, string>;
  usados!: Table<{ jti: string }, string>;
  esperados!: Table<PaseEsperado, string>;
  directorio!: Table<CasaGarita, string>;
  ajustes!: Table<Ajuste, string>;

  constructor(nombre = "las-colinas-garita") {
    super(nombre);
    this.version(1).stores({
      eventos: "id, estado, ocurrido_en, guardia_id",
      revocados: "jti",
      usados: "jti",
      esperados: "jti, valido_desde",
      directorio: "casa_id, codigo",
      ajustes: "clave",
    });
  }
}

let base: BaseGarita | null = null;

/** La base de la garita de este celular. */
export function baseGarita(): BaseGarita {
  base ??= new BaseGarita();
  return base;
}

// -----------------------------------------------------------------------------
// Validar un pase (siempre local: con o sin conexión)
// -----------------------------------------------------------------------------

export type ResultadoValidacion =
  | { tipo: "firma"; firma: Exclude<ResultadoFirma, { valida: true }> }
  | { tipo: "pase"; pase: Pase; decision: Decision };

export async function validarCodigo(
  bd: BaseGarita,
  codigo: string,
  ahora: Date = new Date(),
  direccion: Direccion = "entrada",
): Promise<ResultadoValidacion> {
  const claves = leerClavesPublicas((await bd.ajustes.get("claves_publicas"))?.valor);
  const firma = await verificarFirma(codigo, claves);
  if (!firma.valida) return { tipo: "firma", firma };
  const [revocado, usado] = await Promise.all([
    bd.revocados.get(firma.pase.jti),
    bd.usados.get(firma.pase.jti),
  ]);
  const decision = evaluarPase(
    firma.pase,
    {
      revocados: new Set(revocado ? [revocado.jti] : []),
      usados: new Set(usado ? [usado.jti] : []),
    },
    ahora,
    direccion,
  );
  return { tipo: "pase", pase: firma.pase, decision };
}

// -----------------------------------------------------------------------------
// Registrar entradas y salidas
// -----------------------------------------------------------------------------

export interface NuevoEvento {
  guardiaId: string;
  direccion: Direccion;
  casaId: string;
  codigoCasa: string;
  descripcion: string;
  paseId?: string | null;
  usoUnico?: boolean;
  nota?: string | null;
  enLinea: boolean;
  ahora?: Date;
}

/** Guarda el evento en el celular. Se envía con sincronizar(). */
export async function registrarEvento(bd: BaseGarita, nuevo: NuevoEvento): Promise<EventoGarita> {
  const evento: EventoGarita = {
    id: crypto.randomUUID(),
    guardia_id: nuevo.guardiaId,
    pase_id: nuevo.paseId ?? null,
    casa_id: nuevo.casaId,
    codigo_casa: nuevo.codigoCasa,
    descripcion: nuevo.descripcion,
    uso_unico: Boolean(nuevo.usoUnico),
    direccion: nuevo.direccion,
    ocurrido_en: (nuevo.ahora ?? new Date()).toISOString(),
    sin_conexion: !nuevo.enLinea,
    nota: nuevo.nota?.trim() || null,
    estado: "pendiente",
  };
  await bd.transaction("rw", bd.eventos, bd.usados, async () => {
    await bd.eventos.add(evento);
    if (evento.pase_id && evento.uso_unico && evento.direccion === "entrada") {
      await bd.usados.put({ jti: evento.pase_id });
    }
  });
  return evento;
}

export async function contarPendientes(bd: BaseGarita): Promise<number> {
  return bd.eventos.where("estado").equals("pendiente").count();
}

// -----------------------------------------------------------------------------
// Sincronizar con el servidor
// -----------------------------------------------------------------------------

export interface ResultadoSincronizacion {
  enviados: number;
  pendientes: number;
  /** Eventos de otro guardia que esperan a que esa persona entre en este celular. */
  deOtroGuardia: number;
  error: string | null;
}

/** Los eventos enviados se guardan una semana para la lista de "recientes". */
const DIAS_HISTORIAL = 7;

type Cliente = SupabaseClient<BaseDeDatos>;

export async function sincronizar(
  bd: BaseGarita,
  cliente: Cliente,
  guardiaId: string,
  ahora: Date = new Date(),
): Promise<ResultadoSincronizacion> {
  let error: string | null = null;
  let enviados = 0;

  // 1. Enviar lo pendiente de este guardia (la base solo acepta los suyos).
  const pendientes = await bd.eventos.where("estado").equals("pendiente").toArray();
  const mios = pendientes.filter((e) => e.guardia_id === guardiaId);
  if (mios.length > 0) {
    const { error: errorEnvio } = await cliente.from("eventos_acceso").upsert(
      mios.map((e) => ({
        id: e.id,
        pase_id: e.pase_id,
        casa_id: e.casa_id,
        direccion: e.direccion,
        guardia_id: e.guardia_id,
        ocurrido_en: e.ocurrido_en,
        sin_conexion: e.sin_conexion,
        nota: e.nota,
      })),
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (errorEnvio) {
      error = "No se pudieron enviar los registros. Se reintentará solo.";
      await bd.eventos.bulkUpdate(
        mios.map((e) => ({ key: e.id, changes: { error: errorEnvio.message } })),
      );
    } else {
      enviados = mios.length;
      await bd.eventos.bulkUpdate(
        mios.map((e) => ({ key: e.id, changes: { estado: "enviado" as const, error: undefined } })),
      );
    }
  }

  // 2. Traer lo que la garita necesita para validar sin conexión.
  const [estado, directorio, claves] = await Promise.all([
    cliente.rpc("estado_garita"),
    cliente.rpc("directorio_garita"),
    cliente
      .from("configuracion")
      .select("valor")
      .eq("clave", "pases_claves_publicas")
      .maybeSingle(),
  ]);

  if (estado.error || directorio.error || claves.error) {
    error ??= "No se pudo actualizar la información de la garita.";
  } else {
    const datos = estado.data as unknown as {
      revocados: string[];
      usados: string[];
      esperados: PaseEsperado[];
    };
    await bd.transaction(
      "rw",
      [bd.revocados, bd.usados, bd.esperados, bd.directorio, bd.ajustes, bd.eventos],
      async () => {
        // Las entradas de un solo uso que aún no se envían siguen contando como usadas.
        const usadosLocales = (await bd.eventos.where("estado").equals("pendiente").toArray())
          .filter((e) => e.pase_id && e.uso_unico && e.direccion === "entrada")
          .map((e) => e.pase_id as string);
        await bd.revocados.clear();
        await bd.revocados.bulkPut(datos.revocados.map((jti) => ({ jti })));
        await bd.usados.clear();
        await bd.usados.bulkPut(
          [...new Set([...datos.usados, ...usadosLocales])].map((jti) => ({ jti })),
        );
        await bd.esperados.clear();
        await bd.esperados.bulkPut(datos.esperados);
        await bd.directorio.clear();
        await bd.directorio.bulkPut(directorio.data);
        await bd.ajustes.put({ clave: "claves_publicas", valor: claves.data?.valor ?? [] });
        await bd.ajustes.put({ clave: "ultima_sincronizacion", valor: ahora.toISOString() });
      },
    );
  }

  // 3. Limpiar el historial viejo (solo lo ya enviado).
  const limite = new Date(ahora.getTime() - DIAS_HISTORIAL * 24 * 60 * 60 * 1000).toISOString();
  await bd.eventos
    .where("ocurrido_en")
    .below(limite)
    .and((e) => e.estado === "enviado")
    .delete();

  const restantes = await bd.eventos.where("estado").equals("pendiente").toArray();
  return {
    enviados,
    pendientes: restantes.length,
    deOtroGuardia: restantes.filter((e) => e.guardia_id !== guardiaId).length,
    error,
  };
}

export async function ultimaSincronizacion(bd: BaseGarita): Promise<Date | null> {
  const valor = (await bd.ajustes.get("ultima_sincronizacion"))?.valor;
  return typeof valor === "string" ? new Date(valor) : null;
}
