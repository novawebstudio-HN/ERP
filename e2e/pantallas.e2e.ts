import { expect, test } from "@playwright/test";

// Pantallas de demostración del diseño (sección 7 de CLAUDE.md). Cada una
// debe cargar, mostrar su título y avisar que los datos son ficticios.
const pantallas = [
  { ruta: "residente/", titulo: "Ana Ejemplo" },
  { ruta: "residente/pagos/", titulo: "Pagos" },
  { ruta: "residente/visitas/", titulo: "Visitas" },
  { ruta: "garita/", titulo: "Escanear pase" },
  { ruta: "garita/buscar/", titulo: "Buscar" },
  { ruta: "garita/esperados/", titulo: "Visitas esperadas hoy" },
  { ruta: "garita/registrar/", titulo: "Visita sin anuncio" },
  { ruta: "admin/", titulo: "Panel" },
  { ruta: "admin/transferencias/", titulo: "Transferencias por revisar" },
];

for (const { ruta, titulo } of pantallas) {
  test(`la pantalla ${ruta} carga con datos de demostración`, async ({ page }) => {
    const errores: string[] = [];
    page.on("pageerror", (error) => errores.push(error.message));

    await page.goto(`./${ruta}`);
    await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
    await expect(page.getByText("Vista de demostración — datos ficticios")).toBeVisible();

    const desborde = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(desborde, "La página no debe desbordarse a lo ancho").toBe(false);
    expect(errores).toEqual([]);
  });
}

test("la portada ofrece ver la app como cada rol", async ({ page }) => {
  await page.goto("./");
  for (const rol of ["Residente", "Garita", "Administración"]) {
    await expect(page.getByRole("link", { name: new RegExp(rol) })).toBeVisible();
  }
});

test("la garita muestra el indicador de conexión", async ({ page }) => {
  await page.goto("./garita/");
  await expect(page.getByRole("status").filter({ hasText: "En línea" })).toBeVisible();
});

test("la garita simula la lectura de un pase", async ({ page }) => {
  await page.goto("./garita/");
  await page.getByRole("button", { name: "Simular lectura de un QR" }).click();
  await expect(page.getByRole("heading", { name: "Pase válido" })).toBeVisible();
});

test("el residente crea un pase de visita", async ({ page }) => {
  await page.goto("./residente/visitas/");
  await page.getByLabel("Nombre de la visita").fill("Carlos Prueba");
  await page.getByRole("button", { name: "Crear pase" }).click();
  await expect(page.getByRole("heading", { name: "Pase listo" })).toBeVisible();
  await expect(
    page.locator("section", { hasText: "Pase listo" }).getByRole("img", { name: /Código QR/ }),
  ).toBeVisible();
});

test("la garita no muestra montos de pagos", async ({ page }) => {
  await page.goto("./garita/buscar/");
  await expect(page.locator("main")).not.toContainText(/\bL\s\d/);
});
