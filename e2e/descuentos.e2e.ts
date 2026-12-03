import { expect, test } from "@playwright/test";
import { entrarComoAdministracion, entrarConMfa } from "./apoyo/acciones";
import { crearMiembroJunta, firmarComoJunta, hayEntornoLocal } from "./apoyo/supabase-local";

test.skip(
  !hayEntornoLocal() && !process.env.CI,
  "Necesita Supabase local: npm run supabase:iniciar && npm run supabase:entorno",
);

test("una regla de descuento se activa solo con las tres firmas de la Junta", async ({
  page,
  browser,
}, info) => {
  // Cambia quién ocupa la tesorería: se corre en un solo dispositivo para no chocar.
  test.skip(info.project.name !== "escritorio", "Se prueba una vez, en escritorio");

  const nombre = `Descuento E2E ${Date.now()}`;
  await entrarComoAdministracion(page, "Descuentos E2E");
  await page.getByRole("link", { name: "Descuentos" }).click();
  await page.getByLabel("Nombre de la regla").fill(nombre);
  await page.getByLabel("Porcentaje (%)").fill("10");
  await page.getByLabel("Aplica desde").fill("2026-12-01");
  await page.getByLabel("Hasta (opcional)").fill("2026-12-31");
  await page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(page.getByText(`Regla «${nombre}» guardada como borrador.`)).toBeVisible();
  await page.getByRole("button", { name: `Enviar «${nombre}» a firmas` }).click();
  await expect(page.getByText(`«${nombre}» se envió a la Junta.`)).toBeVisible();

  // Presidencia y secretaría ya firmaron; falta tesorería.
  await firmarComoJunta(nombre, "presidente");
  await firmarComoJunta(nombre, "secretario");

  const tesoreria = await crearMiembroJunta("tesorero", "Tesorería E2E");
  try {
    const contexto = await browser.newContext();
    const junta = await contexto.newPage();
    await entrarConMfa(junta, tesoreria.correo, tesoreria.contrasena);
    await expect(junta.getByRole("heading", { level: 1, name: "Junta Directiva" })).toBeVisible();
    await junta.getByRole("link", { name: "Descuentos" }).click();
    await expect(junta.getByText("Firmas como Tesorería.")).toBeVisible();
    const regla = junta
      .getByRole("list", { name: "Reglas por firmar" })
      .getByRole("listitem")
      .filter({ hasText: nombre });
    await expect(regla).toContainText("faltan 1 aprobación");
    await junta.getByRole("button", { name: `Aprobar «${nombre}»` }).click();
    await expect(junta.getByText(`Aprobaste «${nombre}».`)).toBeVisible();
    await contexto.close();
  } finally {
    await tesoreria.restaurar();
  }

  await page.reload();
  const tarjeta = page
    .getByRole("list", { name: "Reglas de descuento" })
    .getByRole("listitem")
    .filter({ hasText: nombre });
  await expect(tarjeta).toContainText("Activa");
  await expect(tarjeta).toContainText("Tesorería: aprobó");
});
