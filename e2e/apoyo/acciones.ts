import { expect, type Page } from "@playwright/test";
import { crearUsuario } from "./supabase-local";
import { codigoTotp } from "./totp";

/** Entra con correo y contraseña desde la página principal. */
export async function entrar(page: Page, correo: string, contrasena: string) {
  await page.goto("./");
  await page.getByLabel("Correo").fill(correo);
  await page.getByLabel("Contraseña", { exact: true }).fill(contrasena);
  await page.getByRole("button", { name: "Entrar" }).click();
}

/** Crea una cuenta de administración, entra y registra la app autenticadora (MFA). */
export async function entrarComoAdministracion(page: Page, nombre: string) {
  const admin = await crearUsuario({ rol: "administrador", nombre });
  await entrar(page, admin.correo, admin.contrasena);
  await expect(
    page.getByRole("heading", { level: 1, name: "Verificación en dos pasos" }),
  ).toBeVisible();
  const clave = await page.getByLabel("Clave para escribir a mano").getAttribute("data-clave-totp");
  expect(clave).toBeTruthy();
  await page.getByLabel("Código de 6 dígitos").fill(codigoTotp(clave!));
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Panel" })).toBeVisible();
  return admin;
}

/** Entra con una cuenta que necesita MFA (Junta) y registra la app autenticadora. */
export async function entrarConMfa(page: Page, correo: string, contrasena: string) {
  await entrar(page, correo, contrasena);
  await expect(
    page.getByRole("heading", { level: 1, name: "Verificación en dos pasos" }),
  ).toBeVisible();
  const clave = await page.getByLabel("Clave para escribir a mano").getAttribute("data-clave-totp");
  expect(clave).toBeTruthy();
  await page.getByLabel("Código de 6 dígitos").fill(codigoTotp(clave!));
  await page.getByRole("button", { name: "Verificar" }).click();
}
