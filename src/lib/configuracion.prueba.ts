import { describe, expect, it } from "vitest";
import { rutaDelSitio } from "./configuracion";

describe("rutaDelSitio", () => {
  it("agrega la barra inicial cuando falta", () => {
    expect(rutaDelSitio("sin-conexion/")).toBe("/sin-conexion/");
  });

  it("respeta una ruta que ya empieza con barra", () => {
    expect(rutaDelSitio("/garita/")).toBe("/garita/");
  });
});
