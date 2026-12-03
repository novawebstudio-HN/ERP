import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  crearParDeClaves,
  firmarPase,
  reclamosDelPase,
} from "../../../supabase/functions/_compartido/pase";
import {
  BaseGarita,
  contarPendientes,
  registrarEvento,
  sincronizar,
  ultimaSincronizacion,
  validarCodigo,
} from "./almacen";

const GUARDIA = "00000000-0000-4000-a000-000000000008";
const OTRO_GUARDIA = "00000000-0000-4000-a000-000000000009";
const CASA = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const JTI = "11111111-2222-4333-8444-555555555555";

/** Cliente de Supabase de mentira: guarda lo que se envía y responde lo indicado. */
function clienteFalso(opciones: { falla?: boolean; claves?: string[]; usados?: string[] } = {}) {
  const enviados: unknown[] = [];
  const cliente = {
    enviados,
    from(tabla: string) {
      if (tabla === "eventos_acceso") {
        return {
          upsert: async (filas: unknown[]) => {
            if (opciones.falla) return { error: { message: "Failed to fetch" } };
            enviados.push(...filas);
            return { error: null };
          },
        };
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () =>
              opciones.falla
                ? { data: null, error: { message: "Failed to fetch" } }
                : { data: { valor: opciones.claves ?? [] }, error: null },
          }),
        }),
      };
    },
    async rpc(nombre: string) {
      if (opciones.falla) return { data: null, error: { message: "Failed to fetch" } };
      if (nombre === "estado_garita") {
        return {
          data: {
            revocados: ["99999999-2222-4333-8444-555555555555"],
            usados: opciones.usados ?? [],
            esperados: [],
          },
          error: null,
        };
      }
      return {
        data: [
          {
            casa_id: CASA,
            codigo: "B-14",
            bloque: "B",
            estado: "ocupada",
            contacto_principal: "Rosa",
            placas: [],
          },
        ],
        error: null,
      };
    },
  };
  return cliente as unknown as Parameters<typeof sincronizar>[1] & { enviados: unknown[] };
}

let bd: BaseGarita;
beforeEach(() => {
  bd = new BaseGarita(`prueba-${crypto.randomUUID()}`);
});
afterEach(async () => {
  await bd.delete();
});

const nuevo = {
  guardiaId: GUARDIA,
  direccion: "entrada" as const,
  casaId: CASA,
  codigoCasa: "B-14",
  descripcion: "Visita: Carlos",
  paseId: JTI,
  usoUnico: true,
};

describe("registrar sin conexión y sincronizar", () => {
  it("guarda el evento como pendiente y marca el pase de un solo uso como usado", async () => {
    const evento = await registrarEvento(bd, { ...nuevo, enLinea: false });
    expect(evento).toMatchObject({ estado: "pendiente", sin_conexion: true, pase_id: JTI });
    expect(await contarPendientes(bd)).toBe(1);
    expect(await bd.usados.get(JTI)).toEqual({ jti: JTI });
  });

  it("si falla la conexión, el evento sigue pendiente", async () => {
    await registrarEvento(bd, { ...nuevo, enLinea: false });
    const resultado = await sincronizar(bd, clienteFalso({ falla: true }), GUARDIA);
    expect(resultado.enviados).toBe(0);
    expect(resultado.pendientes).toBe(1);
    expect(resultado.error).not.toBeNull();
  });

  it("al volver la conexión envía lo pendiente y trae revocados y directorio", async () => {
    await registrarEvento(bd, { ...nuevo, enLinea: false });
    const cliente = clienteFalso();
    const resultado = await sincronizar(bd, cliente, GUARDIA, new Date("2026-12-05T16:00:00Z"));
    expect(resultado).toMatchObject({ enviados: 1, pendientes: 0, error: null });
    expect(cliente.enviados).toEqual([
      expect.objectContaining({ pase_id: JTI, sin_conexion: true, guardia_id: GUARDIA }),
    ]);
    expect(await bd.revocados.count()).toBe(1);
    expect((await bd.directorio.toArray())[0]?.codigo).toBe("B-14");
    expect(await ultimaSincronizacion(bd)).toEqual(new Date("2026-12-05T16:00:00Z"));
    // El servidor todavía no sabía del uso: el celular lo sigue recordando
    // mientras el pase esté en su lista local.
    expect(await contarPendientes(bd)).toBe(0);
  });

  it("los eventos pendientes de otro guardia esperan a esa persona", async () => {
    await registrarEvento(bd, { ...nuevo, guardiaId: OTRO_GUARDIA, enLinea: false });
    const cliente = clienteFalso();
    const resultado = await sincronizar(bd, cliente, GUARDIA);
    expect(cliente.enviados).toHaveLength(0);
    expect(resultado).toMatchObject({ pendientes: 1, deOtroGuardia: 1 });
    // Y su uso sigue contando aunque el servidor no lo conozca.
    expect(await bd.usados.get(JTI)).toEqual({ jti: JTI });
  });
});

describe("validarCodigo", () => {
  it("valida la firma y el uso único con lo guardado en el celular", async () => {
    const par = await crearParDeClaves();
    const token = await firmarPase(
      reclamosDelPase({
        jti: JTI,
        casa_id: CASA,
        codigo_casa: "B-14",
        tipo: "visita",
        nombre_visita: "Carlos",
        placa: null,
        valido_desde: "2026-12-05T14:00:00Z",
        valido_hasta: "2026-12-05T23:00:00Z",
        uso_unico: true,
      }),
      par.privada,
      par.publica,
    );
    const ahora = new Date("2026-12-05T16:00:00Z");

    // Sin claves guardadas todavía.
    expect(await validarCodigo(bd, token, ahora)).toMatchObject({
      tipo: "firma",
      firma: { motivo: "sin_claves" },
    });

    await sincronizar(bd, clienteFalso({ claves: [par.publica] }), GUARDIA);
    expect(await validarCodigo(bd, token, ahora)).toMatchObject({
      tipo: "pase",
      decision: { puedePasar: true },
    });

    await registrarEvento(bd, { ...nuevo, enLinea: false });
    expect(await validarCodigo(bd, token, ahora)).toMatchObject({
      decision: { puedePasar: false, motivo: "ya_usado" },
    });
    expect(await validarCodigo(bd, token, ahora, "salida")).toMatchObject({
      decision: { puedePasar: true },
    });
  });
});
