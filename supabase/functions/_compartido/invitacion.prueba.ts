import { describe, expect, it } from "vitest";
import { validarInvitacion } from "./invitacion";

const CASA = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

describe("validarInvitacion", () => {
  it("acepta un residente con casa y normaliza el correo y el nombre", () => {
    const resultado = validarInvitacion({
      correo: "  Rosa.Lopez@Correo.HN ",
      nombreCompleto: "  Rosa   López ",
      rol: "residente",
      casaId: CASA.toUpperCase(),
      tipoResidencia: "propietario",
      esContactoPrincipal: true,
    });
    expect(resultado).toEqual({
      valida: true,
      invitacion: {
        correo: "rosa.lopez@correo.hn",
        nombreCompleto: "Rosa López",
        rol: "residente",
        cargoJunta: null,
        casaId: CASA,
        tipoResidencia: "propietario",
        esContactoPrincipal: true,
        urlRetorno: null,
      },
    });
  });

  it("exige casa y tipo de residencia para un residente", () => {
    const resultado = validarInvitacion({
      correo: "a@b.hn",
      nombreCompleto: "Ana Pérez",
      rol: "residente",
    });
    expect(resultado.valida).toBe(false);
    if (!resultado.valida) {
      expect(resultado.errores.casaId).toBeDefined();
      expect(resultado.errores.tipoResidencia).toBeDefined();
    }
  });

  it("exige el cargo para la Junta y lo rechaza para otros roles", () => {
    const sinCargo = validarInvitacion({ correo: "a@b.hn", nombreCompleto: "Ana", rol: "junta" });
    expect(sinCargo.valida).toBe(false);

    const conCargo = validarInvitacion({
      correo: "a@b.hn",
      nombreCompleto: "Ana Pérez",
      rol: "junta",
      cargoJunta: "tesorero",
    });
    expect(conCargo.valida && conCargo.invitacion.cargoJunta).toBe("tesorero");

    const guardiaConCargo = validarInvitacion({
      correo: "a@b.hn",
      nombreCompleto: "Ana Pérez",
      rol: "guardia",
      cargoJunta: "presidente",
    });
    expect(guardiaConCargo.valida).toBe(false);
  });

  it("no vincula casa a quien no es residente", () => {
    const resultado = validarInvitacion({
      correo: "a@b.hn",
      nombreCompleto: "Guardia Uno",
      rol: "guardia",
      casaId: CASA,
    });
    expect(resultado.valida).toBe(false);
  });

  it("el guardia nunca queda como contacto principal", () => {
    const resultado = validarInvitacion({
      correo: "g@b.hn",
      nombreCompleto: "Guardia Uno",
      rol: "guardia",
      esContactoPrincipal: true,
    });
    expect(resultado.valida && resultado.invitacion.esContactoPrincipal).toBe(false);
  });

  it("rechaza correo, nombre y rol inválidos", () => {
    const resultado = validarInvitacion({
      correo: "no-es-correo",
      nombreCompleto: "A",
      rol: "jefe",
    });
    expect(resultado.valida).toBe(false);
    if (!resultado.valida) {
      expect(Object.keys(resultado.errores).sort()).toEqual(["correo", "nombreCompleto", "rol"]);
    }
  });

  it("solo acepta direcciones de retorno http o https", () => {
    const base = { correo: "a@b.hn", nombreCompleto: "Ana Pérez", rol: "guardia" };
    expect(validarInvitacion({ ...base, urlRetorno: "javascript:alert(1)" }).valida).toBe(false);
    const buena = validarInvitacion({
      ...base,
      urlRetorno: "https://novawebstudio-hn.github.io/ERP/nueva-contrasena/",
    });
    expect(buena.valida && buena.invitacion.urlRetorno).toBe(
      "https://novawebstudio-hn.github.io/ERP/nueva-contrasena/",
    );
  });
});
