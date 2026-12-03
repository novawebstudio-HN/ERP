import { describe, expect, it } from "vitest";
import { MENSAJE_GENERAL, mensajeDeError, revisarContrasena } from "./mensajes";

describe("mensajeDeError", () => {
  it("traduce los códigos conocidos de Supabase Auth", () => {
    expect(
      mensajeDeError({ code: "invalid_credentials", message: "Invalid login credentials" }),
    ).toBe("El correo o la contraseña no son correctos.");
  });

  it("nunca muestra el mensaje técnico en inglés", () => {
    expect(mensajeDeError({ code: "algo_raro", message: "Something failed" })).toBe(
      MENSAJE_GENERAL,
    );
    expect(mensajeDeError(new Error("fetch failed"))).toBe(MENSAJE_GENERAL);
  });
});

describe("revisarContrasena", () => {
  it("exige 10 caracteres, letras, números y que coincidan", () => {
    expect(revisarContrasena("corta1", "corta1")).toBe("Usa al menos 10 caracteres.");
    expect(revisarContrasena("solamenteletras", "solamenteletras")).toBe(
      "Combina letras y números.",
    );
    expect(revisarContrasena("Colinas2026x", "Colinas2026y")).toBe(
      "Las dos contraseñas no coinciden.",
    );
    expect(revisarContrasena("Colinas2026x", "Colinas2026x")).toBeNull();
  });
});
