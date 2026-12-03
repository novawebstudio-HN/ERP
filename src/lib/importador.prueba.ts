import { describe, expect, it } from "vitest";
import { leerCsv } from "./excel";
import { analizarPlantilla, plantillaCsv } from "./importador";

describe("analizarPlantilla", () => {
  it("la plantilla de ejemplo se lee sin errores", () => {
    const plan = analizarPlantilla(leerCsv(plantillaCsv()), new Set());
    expect(plan.errores).toEqual([]);
    expect(plan.casasNuevas).toEqual([
      { codigo: "B-14", bloque: "B", estado: "ocupada" },
      { codigo: "B-15", bloque: "B", estado: "desocupada" },
    ]);
    expect(plan.personas).toEqual([
      {
        fila: 2,
        codigoCasa: "B-14",
        nombreCompleto: "Nombre de Ejemplo",
        correo: "ejemplo@correo.hn",
        telefono: "9999-0000",
        tipoResidencia: "propietario",
        esContactoPrincipal: true,
      },
    ]);
  });

  it("acepta encabezados con tildes y otros nombres, y no repite casas que ya existen", () => {
    const plan = analizarPlantilla(
      [
        ["Casa", "Nombre", "Correo electrónico", "Tipo", "Contacto"],
        ["b-14", "Ana", "ANA@X.HN", "Inquilino", "Sí"],
        ["B-14", "Luis", "luis@x.hn", "", ""],
        ["c-1", "", "", "", ""],
        ["", "", "", "", ""],
      ],
      new Set(["B-14"]),
    );
    expect(plan.errores).toEqual([]);
    expect(plan.casasExistentes).toBe(1);
    expect(plan.casasNuevas).toEqual([{ codigo: "C-1", bloque: null, estado: "ocupada" }]);
    expect(plan.personas.map((p) => [p.correo, p.tipoResidencia, p.esContactoPrincipal])).toEqual([
      ["ana@x.hn", "inquilino", true],
      ["luis@x.hn", "propietario", false],
    ]);
  });

  it("explica cada fila con problemas con su número", () => {
    const plan = analizarPlantilla(
      [
        [
          "codigo_casa",
          "nombre_completo",
          "correo",
          "tipo_residencia",
          "contacto_principal",
          "estado_casa",
        ],
        ["B 14", "Ana", "ana@x.hn", "", "", ""],
        ["B-1", "Ana", "no-es-correo", "", "", ""],
        ["B-1", "", "ana@x.hn", "", "", ""],
        ["B-1", "Ana", "", "", "", ""],
        ["B-1", "Ana", "ana@x.hn", "dueño", "", ""],
        ["B-1", "Ana", "ana@x.hn", "", "tal vez", ""],
        ["B-2", "", "", "", "", "vacía"],
        ["B-3", "Uno", "uno@x.hn", "", "si", ""],
        ["B-3", "Dos", "dos@x.hn", "", "si", ""],
        ["B-3", "Uno", "uno@x.hn", "", "", ""],
      ],
      new Set(),
    );
    expect(plan.errores.map((e) => e.fila)).toEqual([2, 3, 4, 5, 6, 7, 8, 10, 11]);
    expect(plan.errores[0]?.mensaje).toContain("letras, números y guiones");
    expect(plan.personas.map((p) => p.correo)).toEqual(["uno@x.hn"]);
  });

  it("sin la columna del código no sigue", () => {
    expect(analizarPlantilla([["nombre"], ["Ana"]], new Set()).errores[0]?.mensaje).toContain(
      "codigo_casa",
    );
    expect(analizarPlantilla([], new Set()).errores[0]?.mensaje).toContain("vacío");
  });
});
