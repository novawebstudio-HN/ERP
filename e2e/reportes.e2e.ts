import { randomInt } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { extractoBac } from "../src/lib/banco/extracto-de-prueba";
import { entrar, entrarComoAdministracion, entrarConMfa } from "./apoyo/acciones";
import {
  correoUnico,
  crearMiembroJunta,
  crearUsuario,
  hayEntornoLocal,
} from "./apoyo/supabase-local";

test.skip(
  !hayEntornoLocal() && !process.env.CI,
  "Necesita Supabase local: npm run supabase:iniciar && npm run supabase:entorno",
);

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

/** Hoy en Honduras como lo escribe el BAC (dd/mm/aaaa). */
function hoyComoElBanco(): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Tegucigalpa",
  }).format(new Date());
}

/** Un residente reporta su transferencia y una administración nueva la aprueba. */
async function transferenciaAprobada(
  browser: Browser,
  oficina: Page,
  casa: string,
  referenciaBanco?: string,
) {
  const monto = `${randomInt(300, 900)}.${String(randomInt(10, 99))}`;
  const contexto = await browser.newContext();
  const page = await contexto.newPage();
  const residente = await crearUsuario({ rol: "residente", nombre: "Vecina Banco E2E", casa });
  await entrar(page, residente.correo, residente.contrasena);
  await page.getByRole("link", { name: "Pagos" }).click();
  await page.getByLabel("Monto transferido (L)").fill(monto);
  if (referenciaBanco) {
    await page.getByLabel("Número de referencia del banco (opcional)").fill(referenciaBanco);
  }
  await page.getByLabel("Foto o PDF del comprobante").setInputFiles({
    name: "comprobante.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await page.getByRole("button", { name: "Enviar comprobante" }).click();
  await expect(page.getByText("Tu comprobante quedó en revisión")).toBeVisible();
  await contexto.close();

  await oficina.getByRole("link", { name: "Transferencias" }).click();
  await expect(
    oficina.getByRole("heading", { level: 1, name: "Transferencias por revisar" }),
  ).toBeVisible();
  // Si ya estaba en la página, se recarga para ver el pago nuevo.
  await oficina.reload();
  const visible = `L ${monto}`;
  await oficina
    .getByRole("list", { name: "Transferencias pendientes" })
    .getByRole("listitem")
    .filter({ hasText: `Casa ${casa} · ${visible}` })
    .getByRole("button", { name: `Aprobar el pago de la casa ${casa}` })
    .click();
  await expect(oficina.getByText(`Pago de ${casa} aprobado`)).toBeVisible();
  return { monto, visible };
}

test("el extracto del BAC verifica solo la transferencia exacta y sugiere la otra", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await entrarComoAdministracion(page, "Conciliación E2E");
  const referencia = String(randomInt(100_000_000, 999_999_999));
  const otraReferencia = String(randomInt(100_000_000, 999_999_999));
  const exacta = await transferenciaAprobada(browser, page, "B-11", referencia);
  const sinReferencia = await transferenciaAprobada(browser, page, "B-12");

  await page.getByRole("link", { name: "Conciliación" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Conciliación con el banco" }),
  ).toBeVisible();
  const fecha = hoyComoElBanco();
  await page.getByLabel("Archivo del extracto (CSV)").setInputFiles({
    name: "estado-de-cuenta.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      extractoBac({
        movimientos: [
          {
            fecha,
            referencia,
            codigo: "TF",
            descripcion: "TEF DE:VECINA E2E",
            debito: "0.00",
            credito: exacta.monto,
          },
          {
            fecha,
            referencia: otraReferencia,
            codigo: "TF",
            descripcion: "TEF DE:OTRA VECINA E2E",
            debito: "0.00",
            credito: sinReferencia.monto,
          },
        ],
      }),
    ),
  });
  await expect(page.getByLabel("Resumen del extracto")).toContainText("Depósitos");
  await page.getByRole("button", { name: "Importar y conciliar" }).click();
  await expect(page.getByText(/Extracto importado: 2 movimiento\(s\) nuevo\(s\)/)).toBeVisible();

  // La exacta se verificó sola.
  const verificadas = page.getByRole("list", { name: "Transferencias verificadas" });
  const automatica = verificadas
    .getByRole("listitem")
    .filter({ hasText: `Casa B-11 · ${exacta.visible}` });
  await expect(automatica).toContainText("Automática");

  // La otra queda como sugerencia y se confirma a mano.
  await page
    .getByRole("list", { name: "Sugerencias de conciliación" })
    .getByRole("button", {
      name: `Confirmar que el depósito ${otraReferencia} es el pago de la casa B-12`,
    })
    .click();
  await expect(page.getByText("Pago de la casa B-12 verificado con el banco.")).toBeVisible();
  await expect(
    verificadas.getByRole("listitem").filter({ hasText: `Casa B-12 · ${sinReferencia.visible}` }),
  ).toContainText("Confirmada a mano");

  // Deshacer pide motivo y el depósito vuelve a quedar sin pago.
  await automatica
    .getByRole("button", { name: "Deshacer la verificación del pago de la casa B-11" })
    .click();
  await automatica.getByLabel("Por qué se deshace").fill("Era el depósito de otra casa");
  await automatica.getByRole("button", { name: "Deshacer verificación" }).click();
  await expect(
    page.getByText("Se deshizo la verificación del pago de la casa B-11."),
  ).toBeVisible();
  await expect(
    page
      .getByRole("list", { name: "Depósitos sin pago" })
      .getByRole("listitem")
      .filter({ hasText: `ref. ${referencia}` }),
  ).toBeVisible();

  // El mismo archivo no se importa dos veces.
  await page.reload();
  await page.getByLabel("Archivo del extracto (CSV)").setInputFiles({
    name: "estado-de-cuenta.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      extractoBac({
        movimientos: [
          {
            fecha,
            referencia,
            codigo: "TF",
            descripcion: "TEF DE:VECINA E2E",
            debito: "0.00",
            credito: exacta.monto,
          },
          {
            fecha,
            referencia: otraReferencia,
            codigo: "TF",
            descripcion: "TEF DE:OTRA VECINA E2E",
            debito: "0.00",
            credito: sinReferencia.monto,
          },
        ],
      }),
    ),
  });
  await page.getByRole("button", { name: "Importar y conciliar" }).click();
  await expect(page.getByText("Ese archivo ya se había importado.")).toBeVisible();
});

test("un archivo que no es del BAC se rechaza antes de subirlo", async ({ page }) => {
  await entrarComoAdministracion(page, "Extracto Malo E2E");
  await page.getByRole("link", { name: "Conciliación" }).click();
  await page.getByLabel("Archivo del extracto (CSV)").setInputFiles({
    name: "otra-cosa.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("a,b,c\n1,2,3\n"),
  });
  await expect(page.getByRole("button", { name: "Importar y conciliar" })).toBeHidden();
  await expect(
    page.getByText("Ese archivo no parece un extracto del BAC.", { exact: false }),
  ).toBeVisible();
});

test("la administración descarga los reportes en Excel y revisa el cuadre del mes", async ({
  page,
}) => {
  await entrarComoAdministracion(page, "Reportes E2E");
  await page.getByRole("link", { name: "Reportes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Reportes" })).toBeVisible();

  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Descargar Excel de pagos" }).click(),
  ]);
  expect(descarga.suggestedFilename()).toMatch(/^las-colinas-pagos-\d{4}-\d{2}-\d{2}-a-.+\.xlsx$/);

  const [cuadre] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Descargar Excel del cuadre" }).click(),
  ]);
  expect(cuadre.suggestedFilename()).toMatch(/^las-colinas-cuadre-\d{4}-\d{2}\.xlsx$/);
  await expect(page.getByRole("table", { name: "Cuadre del mes" })).toContainText("Total recibido");

  // El cierre pide confirmación (cerrar de verdad se prueba en la base: no se deshace).
  await page.getByRole("link", { name: "Cierre de mes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cierre de mes" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Cuadre del mes" })).toBeVisible();
  const boton = page.getByRole("button", { name: /^Cerrar / });
  if (await boton.isVisible()) {
    await boton.click();
    await expect(page.getByRole("button", { name: "Sí, cerrar el mes" })).toBeVisible();
    await page.getByRole("button", { name: "Cancelar" }).click();
  } else {
    await expect(page.getByText(/Mes cerrado el/)).toBeVisible();
  }
});

test("la importación revisa el archivo y crea casas e invitaciones", async ({ page }) => {
  await entrarComoAdministracion(page, "Importación E2E");
  await page.getByRole("link", { name: "Importar" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Importar casas y residentes" }),
  ).toBeVisible();

  const [plantilla] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Descargar plantilla" }).click(),
  ]);
  expect(plantilla.suggestedFilename()).toBe("las-colinas-plantilla-residentes.csv");

  // Con un error no se importa nada.
  const encabezado =
    "codigo_casa,bloque,estado_casa,nombre_completo,correo,telefono,tipo_residencia,contacto_principal";
  await page.getByLabel("Archivo (Excel o CSV)").setInputFiles({
    name: "residentes.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`${encabezado}\nB-11,B,ocupada,Sin Correo,,,propietario,si\n`),
  });
  await expect(page.getByRole("list", { name: "Errores del archivo" })).toContainText("Fila 2");
  await expect(page.getByRole("button", { name: "Importar" })).toBeHidden();

  const casa = `Z-${randomInt(1000, 9999)}`;
  const correo = correoUnico("importada");
  await page.getByLabel("Archivo (Excel o CSV)").setInputFiles({
    name: "residentes.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      `${encabezado}\n${casa},Z,ocupada,Vecina Importada,${correo},9999-0000,propietario,si\n`,
    ),
  });
  const vista = page.getByLabel("Vista previa de la importación");
  await expect(vista).toContainText("Casas nuevas1");
  await page.getByRole("button", { name: "Importar" }).click();
  await expect(page.getByText("1 de 1 persona quedó lista.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Resultado por persona" })).toContainText(
    `Invitación enviada a ${correo}.`,
  );
});

test("la Junta ve los reportes y la bitácora, sin poder cerrar meses", async ({ page }) => {
  const secretaria = await crearMiembroJunta("secretario", "Secretaría E2E");
  try {
    await entrarConMfa(page, secretaria.correo, secretaria.contrasena);
    await page.getByRole("link", { name: "Reportes" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Reportes" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Cuadre del mes" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Cerrar / })).toHaveCount(0);

    await page.getByRole("link", { name: "Bitácora" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Bitácora" })).toBeVisible();
    await page.getByLabel("Qué se cambió").selectOption({ label: "Roles" });
    await expect(page.getByRole("list", { name: "Registros de la bitácora" })).toBeVisible();
  } finally {
    await secretaria.restaurar();
  }
});
