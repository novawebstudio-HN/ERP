import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  crearParDeClaves,
  firmarPase,
  idDeClave,
  reclamosDelPase,
  type DatosPase,
} from "../../../supabase/functions/_compartido/pase";
import {
  leerClavesPublicas,
  enlaceDelPase,
  evaluarPase,
  leerPaseSinVerificar,
  verificarFirma,
  type Pase,
} from "./pase";

function parDeClaves() {
  const jwk = generateKeyPairSync("ed25519").privateKey.export({ format: "jwk" });
  return { d: jwk.d as string, x: jwk.x as string };
}

const DATOS: DatosPase = {
  jti: "11111111-2222-4333-8444-555555555555",
  casa_id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  codigo_casa: "B-14",
  tipo: "visita",
  nombre_visita: "Carlos Mejía",
  placa: "HAB1234",
  valido_desde: "2026-12-05T14:00:00Z",
  valido_hasta: "2026-12-06T05:59:00Z",
  uso_unico: true,
};

describe("firma y verificación de pases", () => {
  const claves = parDeClaves();

  it("un pase firmado se verifica con la clave pública y conserva sus datos", async () => {
    const token = await firmarPase(reclamosDelPase(DATOS), claves.d, claves.x);
    const resultado = await verificarFirma(token, [claves.x]);
    expect(resultado).toEqual({
      valida: true,
      pase: {
        jti: DATOS.jti,
        casaId: DATOS.casa_id,
        codigoCasa: "B-14",
        tipo: "visita",
        usoUnico: true,
        nombreVisita: "Carlos Mejía",
        placa: "HAB1234",
        validoDesde: new Date("2026-12-05T14:00:00Z"),
        validoHasta: new Date("2026-12-06T05:59:00Z"),
      },
    });
  });

  it("es corto para que el QR se lea fácil", async () => {
    const token = await firmarPase(reclamosDelPase(DATOS), claves.d, claves.x);
    expect(token.length).toBeLessThan(450);
  });

  it("rechaza un pase alterado", async () => {
    const token = await firmarPase(reclamosDelPase(DATOS), claves.d, claves.x);
    const [encabezado, , firma] = token.split(".");
    const otroCuerpo = Buffer.from(
      JSON.stringify({ ...reclamosDelPase(DATOS), cod: "A-01" }),
    ).toString("base64url");
    expect(await verificarFirma(`${encabezado}.${otroCuerpo}.${firma}`, [claves.x])).toEqual({
      valida: false,
      motivo: "firma",
    });
  });

  it("rechaza un pase firmado con otra clave", async () => {
    const otra = parDeClaves();
    const token = await firmarPase(reclamosDelPase(DATOS), otra.d, otra.x);
    expect(await verificarFirma(token, [claves.x])).toEqual({ valida: false, motivo: "firma" });
  });

  it("acepta varias claves públicas (para cambiar la clave sin romper pases)", async () => {
    const nueva = parDeClaves();
    const token = await firmarPase(reclamosDelPase(DATOS), nueva.d, nueva.x);
    const resultado = await verificarFirma(token, [claves.x, nueva.x]);
    expect(resultado.valida).toBe(true);
    expect(idDeClave(nueva.x)).toHaveLength(8);
  });

  it("rechaza textos que no son pases y avisa si faltan claves", async () => {
    expect(await verificarFirma("hola", [claves.x])).toEqual({ valida: false, motivo: "formato" });
    expect(await verificarFirma("a.b.c", [])).toEqual({ valida: false, motivo: "sin_claves" });
  });

  it("lee el pase sin verificar para mostrarlo a la visita", async () => {
    const token = await firmarPase(reclamosDelPase(DATOS), claves.d, claves.x);
    expect(leerPaseSinVerificar(token)?.nombreVisita).toBe("Carlos Mejía");
    expect(leerPaseSinVerificar("no-es-un-token")).toBeNull();
  });
});

describe("evaluarPase", () => {
  const pase: Pase = {
    jti: DATOS.jti,
    casaId: DATOS.casa_id,
    codigoCasa: "B-14",
    tipo: "visita",
    usoUnico: true,
    nombreVisita: "Carlos",
    placa: null,
    validoDesde: new Date("2026-12-05T14:00:00Z"),
    validoHasta: new Date("2026-12-05T20:00:00Z"),
  };
  const vacias = { revocados: new Set<string>(), usados: new Set<string>() };
  const durante = new Date("2026-12-05T16:00:00Z");

  it("deja pasar un pase vigente", () => {
    expect(evaluarPase(pase, vacias, durante)).toEqual({ puedePasar: true });
  });

  it("no deja pasar un pase revocado, vencido o que todavía no empieza", () => {
    expect(evaluarPase(pase, { ...vacias, revocados: new Set([pase.jti]) }, durante)).toMatchObject(
      { puedePasar: false, motivo: "revocado" },
    );
    expect(evaluarPase(pase, vacias, new Date("2026-12-05T21:00:00Z"))).toMatchObject({
      motivo: "vencido",
    });
    expect(evaluarPase(pase, vacias, new Date("2026-12-05T12:00:00Z"))).toMatchObject({
      motivo: "todavia_no",
    });
  });

  it("tolera 5 minutos de diferencia en el reloj", () => {
    expect(evaluarPase(pase, vacias, new Date("2026-12-05T20:04:00Z")).puedePasar).toBe(true);
    expect(evaluarPase(pase, vacias, new Date("2026-12-05T13:56:00Z")).puedePasar).toBe(true);
  });

  it("un pase de un solo uso no entra dos veces, pero sí puede salir", () => {
    const usado = { ...vacias, usados: new Set([pase.jti]) };
    expect(evaluarPase(pase, usado, durante)).toMatchObject({ motivo: "ya_usado" });
    expect(evaluarPase(pase, usado, durante, "salida")).toEqual({ puedePasar: true });
    expect(evaluarPase({ ...pase, usoUnico: false }, usado, durante).puedePasar).toBe(true);
  });

  it("la salida se registra aunque el pase haya vencido", () => {
    expect(evaluarPase(pase, vacias, new Date("2026-12-06T08:00:00Z"), "salida").puedePasar).toBe(
      true,
    );
  });
});

describe("utilidades", () => {
  it("lee las claves públicas de la configuración y descarta lo que no es clave", async () => {
    const { publica } = await crearParDeClaves();
    expect(leerClavesPublicas([publica, "corta", 5])).toEqual([publica]);
    expect(leerClavesPublicas(null)).toEqual([]);
  });

  it("crea pares de claves con los que se firma y verifica", async () => {
    const par = await crearParDeClaves();
    const token = await firmarPase(reclamosDelPase(DATOS), par.privada, par.publica);
    expect((await verificarFirma(token, [par.publica])).valida).toBe(true);
  });

  it("el enlace del pase lleva el token después del #", () => {
    expect(enlaceDelPase("x.y.z", "https://ejemplo.hn", "/ERP")).toBe(
      "https://ejemplo.hn/ERP/pase/#x.y.z",
    );
  });
});
