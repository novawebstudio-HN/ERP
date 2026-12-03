import { expect, test } from "@playwright/test";

test("la página de inicio carga en español", async ({ page }) => {
  await page.goto("./");
  await expect(page).toHaveTitle("Las Colinas");
  await expect(page.locator("html")).toHaveAttribute("lang", "es-HN");
  await expect(page.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "¿Olvidaste tu contraseña?" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "En línea" })).toBeVisible();
});

test("el manifest permite instalar la app", async ({ page, request }) => {
  await page.goto("./");
  const enlace = page.locator('link[rel="manifest"]');
  const href = await enlace.getAttribute("href");
  expect(href).toBeTruthy();

  const respuesta = await request.get(new URL(href!, page.url()).toString());
  expect(respuesta.ok()).toBe(true);
  const manifest = await respuesta.json();
  expect(manifest.short_name).toBe("Las Colinas");
  expect(manifest.display).toBe("standalone");
  expect(manifest.lang).toBe("es-HN");

  const tamanos = manifest.icons.map((icono: { sizes: string }) => icono.sizes);
  expect(tamanos).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const icono of manifest.icons as { src: string }[]) {
    const imagen = await request.get(new URL(icono.src, page.url()).toString());
    expect(imagen.ok(), `No se encontró el ícono ${icono.src}`).toBe(true);
  }
});

test("la app abre sin conexión después de la primera visita", async ({ page, context }) => {
  await page.goto("./");
  // Esperar a que el service worker quede activo y controlando la página.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((listo) =>
        navigator.serviceWorker.addEventListener("controllerchange", listo, { once: true }),
      );
    }
  });

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Sin conexión" })).toBeVisible();

  // Una página que nunca se visitó también abre, porque se guardó al instalar.
  await page.goto("sin-conexion/");
  await expect(page.getByRole("heading", { level: 1, name: "Sin conexión" })).toBeVisible();
});
