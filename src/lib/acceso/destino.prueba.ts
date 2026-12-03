import { describe, expect, it } from "vitest";
import {
  destinoTrasEntrar,
  normalizarRoles,
  permisoParaVista,
  vieneDeCorreoDeContrasena,
} from "./destino";

describe("destinoTrasEntrar", () => {
  it("manda a cada rol único a su vista", () => {
    expect(destinoTrasEntrar({ roles: ["residente"], nivelActual: "aal1" })).toBe("/residente/");
    expect(destinoTrasEntrar({ roles: ["guardia"], nivelActual: "aal1" })).toBe("/garita/");
    expect(destinoTrasEntrar({ roles: ["administrador"], nivelActual: "aal2" })).toBe("/admin/");
    expect(destinoTrasEntrar({ roles: ["junta"], nivelActual: "aal2" })).toBe("/junta/");
  });

  it("exige MFA a la administración y a la Junta antes de entrar", () => {
    expect(destinoTrasEntrar({ roles: ["administrador"], nivelActual: "aal1" })).toBe(
      "/verificacion/",
    );
    expect(destinoTrasEntrar({ roles: ["residente", "junta"], nivelActual: "aal1" })).toBe(
      "/verificacion/",
    );
  });

  it("deja elegir la vista a quien tiene varios roles", () => {
    expect(destinoTrasEntrar({ roles: ["residente", "junta"], nivelActual: "aal2" })).toBe(
      "/elegir-vista/",
    );
  });

  it("avisa cuando la cuenta no tiene ningún rol", () => {
    expect(destinoTrasEntrar({ roles: [], nivelActual: "aal1" })).toBe("/sin-acceso/");
  });
});

describe("permisoParaVista", () => {
  it("no deja entrar a una vista sin el rol", () => {
    expect(permisoParaVista({ roles: ["guardia"], nivelActual: "aal1" }, "administrador")).toBe(
      "sin-rol",
    );
  });

  it("pide MFA aunque la vista sea la de residente si también es Junta", () => {
    expect(
      permisoParaVista({ roles: ["residente", "junta"], nivelActual: "aal1" }, "residente"),
    ).toBe("falta-mfa");
  });

  it("permite la vista con el rol y el nivel correctos", () => {
    expect(
      permisoParaVista({ roles: ["administrador"], nivelActual: "aal2" }, "administrador"),
    ).toBe("permitido");
  });
});

describe("normalizarRoles", () => {
  it("ordena, quita repetidos e ignora roles desconocidos", () => {
    expect(normalizarRoles(["junta", "residente", "junta", "otro"])).toEqual([
      "residente",
      "junta",
    ]);
  });
});

describe("vieneDeCorreoDeContrasena", () => {
  it.each([
    ["#access_token=abc&expires_in=3600&type=invite", true],
    ["#access_token=abc&type=recovery", true],
    ["#access_token=abc&type=magiclink", false],
    ["#type=invite", false],
    ["#error=access_denied&error_description=Email+link+is+invalid", false],
    ["", false],
  ])("%s → %s", (hash, esperado) => {
    expect(vieneDeCorreoDeContrasena(hash)).toBe(esperado);
  });
});
