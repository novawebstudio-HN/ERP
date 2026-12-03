import { expect, test, type Page } from "@playwright/test";
import {
  crearUsuario,
  correoUnico,
  enlaceDelCorreo,
  hayEntornoLocal,
} from "./apoyo/supabase-local";
import { codigoTotp } from "./apoyo/totp";

// Estas pruebas usan el Supabase local (npm run supabase:iniciar y
// npm run supabase:entorno). En el CI siempre corren: si falta, fallan.
test.skip(
  !hayEntornoLocal() && !process.env.CI,
  "Necesita Supabase local: npm run supabase:iniciar && npm run supabase:entorno",
);
test.beforeAll(() => {
  if (!hayEntornoLocal()) {
    throw new Error("Falta el Supabase local para las pruebas de acceso (ver README).");
  }
});

async function entrar(page: Page, correo: string, contrasena: string) {
  await page.goto("./");
  await page.getByLabel("Correo").fill(correo);
  await page.getByLabel("Contraseña", { exact: true }).fill(contrasena);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("un residente entra, ve el estado de su casa y sale", async ({ page }) => {
  const rosa = await crearUsuario({ rol: "residente", nombre: "Residente E2E", casa: "B-14" });
  await entrar(page, rosa.correo, rosa.contrasena);

  await expect(page).toHaveURL(/\/residente\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Hola, Residente E2E" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Casa B-14" })).toBeVisible();

  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
});

test("una contraseña incorrecta muestra un error en español", async ({ page }) => {
  const persona = await crearUsuario({ rol: "residente", nombre: "Otra Residente", casa: "A-02" });
  await entrar(page, persona.correo, "NoEsLaClave123");
  await expect(
    page.getByRole("alert").filter({ hasText: "El correo o la contraseña no son correctos." }),
  ).toBeVisible();
});

test("sin sesión, la vista de administración manda a entrar", async ({ page }) => {
  await page.goto("./admin/");
  await expect(page.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
});

test("el guardia ve el directorio sin montos y no puede abrir la administración", async ({
  page,
}) => {
  const guardia = await crearUsuario({ rol: "guardia", nombre: "Guardia E2E" });
  await entrar(page, guardia.correo, guardia.contrasena);

  await expect(page).toHaveURL(/\/garita\/$/);
  await page.getByLabel("Casa, placa o nombre").fill("HAB1234");
  const lista = page.getByRole("list", { name: "Casas encontradas" });
  await expect(lista).toContainText("B-14");
  await expect(page.locator("main")).not.toContainText(/\bL\s?\d/);

  await page.goto("./admin/");
  await expect(page.getByText("No tienes acceso a esta sección")).toBeVisible();
});

test("la administración pasa por la verificación en dos pasos e invita a una vecina", async ({
  page,
  browser,
}) => {
  const admin = await crearUsuario({ rol: "administrador", nombre: "Administración E2E" });
  await entrar(page, admin.correo, admin.contrasena);

  // Primer ingreso: registrar la app autenticadora.
  await expect(
    page.getByRole("heading", { level: 1, name: "Verificación en dos pasos" }),
  ).toBeVisible();
  const clave = await page.getByLabel("Clave para escribir a mano").getAttribute("data-clave-totp");
  expect(clave).toBeTruthy();
  await page.getByLabel("Código de 6 dígitos").fill(codigoTotp(clave!));
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Personas y accesos" })).toBeVisible();

  // Invitar a una residente de B-15.
  const correoVecina = correoUnico("vecina");
  await page.getByLabel("Nombre completo").fill("Vecina Invitada");
  await page.getByLabel("Correo").fill(correoVecina);
  await page.getByLabel("Casa", { exact: true }).selectOption({ label: "B-15" });
  await page.getByLabel("Vive en la casa como").selectOption("inquilino");
  await page.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText(`Invitación enviada a ${correoVecina}.`)).toBeVisible();

  // La vecina abre el correo en su propio teléfono y crea su contraseña.
  const enlace = await enlaceDelCorreo(correoVecina);
  const contexto = await browser.newContext();
  const telefono = await contexto.newPage();
  await telefono.goto(enlace);
  await expect(
    telefono.getByRole("heading", { level: 1, name: "Crea tu contraseña" }),
  ).toBeVisible();
  await telefono.getByLabel("Contraseña nueva").fill("Vecina.Nueva.2026");
  await telefono.getByLabel("Repite la contraseña").fill("Vecina.Nueva.2026");
  await telefono.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(telefono.getByRole("heading", { name: "Casa B-15" })).toBeVisible();
  await contexto.close();
});
