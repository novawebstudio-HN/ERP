import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Insignia, type EstadoInsignia } from "./Insignia";

describe("Insignia", () => {
  it.each<[EstadoInsignia, string]>([
    ["al_dia", "Al día"],
    ["en_mora", "En mora"],
    ["pendiente", "Pendiente"],
    ["en_revision", "En revisión"],
    ["aprobado", "Aprobado"],
    ["rechazado", "Rechazado"],
  ])("el estado %s muestra el texto «%s»", (estado, texto) => {
    render(<Insignia estado={estado} />);
    expect(screen.getByText(texto)).toBeInTheDocument();
  });

  it("usa los colores de éxito para «Al día» y de peligro para «En mora»", () => {
    render(
      <>
        <Insignia estado="al_dia" />
        <Insignia estado="en_mora" />
      </>,
    );
    expect(screen.getByText("Al día")).toHaveClass("bg-exito-fondo", "text-exito-texto");
    expect(screen.getByText("En mora")).toHaveClass("bg-peligro-fondo", "text-peligro-texto");
  });

  it("permite cambiar el texto sin perder el color del estado", () => {
    render(<Insignia estado="pendiente" texto="Vence el 10 dic" />);
    expect(screen.getByText("Vence el 10 dic")).toHaveClass("bg-alerta-fondo");
  });
});
