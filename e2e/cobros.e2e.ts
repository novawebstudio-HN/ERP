import { expect, test } from "@playwright/test";
import { entrar, entrarComoAdministracion } from "./apoyo/acciones";
import { crearUsuario, hayEntornoLocal } from "./apoyo/supabase-local";

// Usan el Supabase local con Storage (npm run supabase:iniciar && npm run supabase:entorno).
test.skip(
  !hayEntornoLocal() && !process.env.CI,
  "Necesita Supabase local: npm run supabase:iniciar && npm run supabase:entorno",
);

// Una imagen PNG de 1×1 para el comprobante.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

/** Un monto distinto en cada corrida para encontrar el pago sin confundirlo con otros. */
function montoUnico(): { texto: string; visible: string } {
  const lempiras = 100 + Math.floor(Math.random() * 900);
  const centavos = 10 + Math.floor(Math.random() * 89);
  return { texto: `${lempiras}.${centavos}`, visible: `L ${lempiras}.${centavos}` };
}

test("un residente sube su comprobante y la administración lo aprueba", async ({
  page,
  browser,
}) => {
  const residente = await crearUsuario({ rol: "residente", nombre: "Pagadora E2E", casa: "B-13" });
  await entrar(page, residente.correo, residente.contrasena);
  await expect(page.getByRole("heading", { name: "Casa B-13" })).toBeVisible();

  await page.getByRole("link", { name: "Pagar o subir comprobante" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pagos" })).toBeVisible();
  await expect(page.getByLabel("Referencia", { exact: true })).toHaveValue(/^B13-\d{4}-\d{2}$/);

  const monto = montoUnico();
  await page.getByLabel("Monto transferido (L)").fill(monto.texto);
  await page.getByLabel("Foto o PDF del comprobante").setInputFiles({
    name: "comprobante.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await page.getByRole("button", { name: "Enviar comprobante" }).click();
  await expect(page.getByText("Tu comprobante quedó en revisión")).toBeVisible();
  const historial = page.getByRole("list", { name: "Historial de pagos" });
  await expect(historial.getByRole("listitem").filter({ hasText: monto.visible })).toContainText(
    "En revisión",
  );

  // La administración lo revisa desde su propia sesión.
  const contexto = await browser.newContext();
  const oficina = await contexto.newPage();
  await entrarComoAdministracion(oficina, "Revisión E2E");
  await oficina.getByRole("link", { name: "Transferencias" }).click();
  const tarjeta = oficina
    .getByRole("list", { name: "Transferencias pendientes" })
    .getByRole("listitem")
    .filter({ hasText: `Casa B-13 · ${monto.visible}` });
  await expect(tarjeta.getByRole("img", { name: "Comprobante de la casa B-13" })).toBeVisible();
  await tarjeta.getByRole("button", { name: "Aprobar el pago de la casa B-13" }).click();
  await expect(oficina.getByText("Pago de B-13 aprobado")).toBeVisible();
  await contexto.close();

  // La residente ve su pago aprobado.
  await page.reload();
  await expect(historial.getByRole("listitem").filter({ hasText: monto.visible })).toContainText(
    "Aprobado",
  );
});

test("la administración rechaza una transferencia con motivo", async ({ page, browser }) => {
  const residente = await crearUsuario({ rol: "residente", nombre: "Rechazo E2E", casa: "B-10" });
  await entrar(page, residente.correo, residente.contrasena);
  await page.getByRole("link", { name: "Pagos" }).click();
  const monto = montoUnico();
  await page.getByLabel("Monto transferido (L)").fill(monto.texto);
  await page.getByLabel("Foto o PDF del comprobante").setInputFiles({
    name: "borroso.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await page.getByRole("button", { name: "Enviar comprobante" }).click();
  await expect(page.getByText("Tu comprobante quedó en revisión")).toBeVisible();

  const contexto = await browser.newContext();
  const oficina = await contexto.newPage();
  await entrarComoAdministracion(oficina, "Rechazo Oficina E2E");
  await oficina.getByRole("link", { name: "Transferencias" }).click();
  const tarjeta = oficina
    .getByRole("list", { name: "Transferencias pendientes" })
    .getByRole("listitem")
    .filter({ hasText: `Casa B-10 · ${monto.visible}` });
  await tarjeta.getByRole("button", { name: "Rechazar el pago de la casa B-10" }).click();
  await tarjeta.getByLabel("Motivo del rechazo").fill("El comprobante no se lee");
  await tarjeta.getByRole("button", { name: "Confirmar rechazo" }).click();
  await expect(oficina.getByText("Pago de B-10 rechazado.")).toBeVisible();
  await contexto.close();

  await page.reload();
  const pago = page
    .getByRole("list", { name: "Historial de pagos" })
    .getByRole("listitem")
    .filter({ hasText: monto.visible });
  await expect(pago).toContainText("Rechazado");
  await expect(pago).toContainText("El comprobante no se lee");
});

test("la administración registra efectivo con recibo y lo anula con motivo", async ({ page }) => {
  await entrarComoAdministracion(page, "Efectivo E2E");
  await page.getByRole("link", { name: "Efectivo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Efectivo en oficina" })).toBeVisible();

  const monto = montoUnico();
  await page.getByLabel("Casa").selectOption({ label: "B-11" });
  await page.getByLabel("Monto en lempiras").fill(monto.texto);
  await page.getByRole("button", { name: "Registrar y emitir recibo" }).click();
  await expect(page.getByRole("heading", { name: /^Recibo N\.º \d{6}$/ })).toBeVisible();
  await expect(
    page.getByText(`Pago de ${monto.visible} registrado para la casa B-11.`),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Enviar por WhatsApp" })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/\?text=/,
  );

  // Anular desde el estado de cuenta de la casa.
  await page.getByRole("link", { name: "Panel" }).click();
  await page.getByRole("link", { name: "B-11", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Casa B-11" })).toBeVisible();
  await page.getByRole("button", { name: `Anular el pago de ${monto.visible}` }).click();
  await page.getByLabel("Motivo de la anulación").fill("Se registró en la casa equivocada");
  await page.getByRole("button", { name: "Confirmar anulación" }).click();
  await expect(page.getByText(`Pago de ${monto.visible} anulado.`)).toBeVisible();
  const pago = page.getByRole("listitem").filter({ hasText: monto.visible });
  await expect(pago).toContainText("Anulado");
  await expect(pago).toContainText("Se registró en la casa equivocada");
});
