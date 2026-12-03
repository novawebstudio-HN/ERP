import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IndicadorConexion } from "./IndicadorConexion";

function simularConexion(enLinea: boolean) {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(enLinea);
}

describe("IndicadorConexion", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("muestra «En línea» cuando hay conexión", () => {
    simularConexion(true);
    render(<IndicadorConexion />);
    expect(screen.getByRole("status")).toHaveTextContent("En línea");
  });

  it("muestra «Sin conexión» cuando no hay internet", () => {
    simularConexion(false);
    render(<IndicadorConexion />);
    expect(screen.getByRole("status")).toHaveTextContent("Sin conexión");
  });

  it("se actualiza solo cuando se pierde y vuelve la conexión", () => {
    simularConexion(true);
    render(<IndicadorConexion />);

    act(() => {
      simularConexion(false);
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByRole("status")).toHaveTextContent("Sin conexión");

    act(() => {
      simularConexion(true);
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.getByRole("status")).toHaveTextContent("En línea");
  });
});
