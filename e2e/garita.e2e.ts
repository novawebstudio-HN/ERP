import { expect, test, type Browser, type Page } from "@playwright/test";
import { entrar, entrarComoAdministracion } from "./apoyo/acciones";
import { crearUsuario, eventosDelPase, hayEntornoLocal } from "./apoyo/supabase-local";

test.skip(
  !hayEntornoLocal() && !process.env.CI,
  "Necesita Supabase local: npm run supabase:iniciar && npm run supabase:entorno",
);

/** Lee el jti (id del pase) del token, sin verificarlo. */
function idDelPase(token: string): string {
  const cuerpo = token.split(".")[1] ?? "";
  return (JSON.parse(Buffer.from(cuerpo, "base64url").toString()) as { jti: string }).jti;
}

/** El residente crea un pase de visita y se devuelve el token que va en el enlace de WhatsApp. */
async function crearPaseDeVisita(page: Page, nombreVisita: string): Promise<string> {
  await page.getByRole("link", { name: "Visitas" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Visitas" })).toBeVisible();
  await page.getByLabel("Nombre de la visita").fill(nombreVisita);
  await page.getByLabel("Placa del vehículo (opcional)").fill("hcd 1234");
  await page.getByRole("button", { name: "Crear pase" }).click();
  await expect(page.getByText("Pase listo. Envíaselo a tu visita.")).toBeVisible();
  await expect(
    page.getByRole("img", { name: `Código QR del pase de ${nombreVisita}` }),
  ).toBeVisible();

  const href = await page.getByRole("link", { name: "Enviar por WhatsApp" }).getAttribute("href");
  const texto = decodeURIComponent(new URL(href!).searchParams.get("text") ?? "");
  const token = /\/pase\/#(\S+)/.exec(texto)?.[1];
  expect(token).toBeTruthy();
  return token!;
}

/** Abre la garita como un guardia nuevo, en su propio "celular", y espera la primera sincronización. */
async function abrirGarita(browser: Browser, nombre: string) {
  const contexto = await browser.newContext();
  const page = await contexto.newPage();
  const guardia = await crearUsuario({ rol: "guardia", nombre });
  await entrar(page, guardia.correo, guardia.contrasena);
  await expect(page.getByRole("heading", { level: 1, name: "Escanear pase" })).toBeVisible();
  await expect(page.getByText(/^Actualizado:/)).toBeVisible();
  return { contexto, page };
}

async function validarCodigo(page: Page, token: string) {
  await page.getByText("Escribir o pegar el código").click();
  await page.getByLabel("Código del pase").fill(token);
  await page.getByRole("button", { name: "Validar código" }).click();
}

test("la visita recibe su pase por WhatsApp y lo ve sin iniciar sesión", async ({
  page,
  browser,
}) => {
  const residente = await crearUsuario({
    rol: "residente",
    nombre: "Anfitriona E2E",
    casa: "B-15",
  });
  await entrar(page, residente.correo, residente.contrasena);
  const token = await crearPaseDeVisita(page, "Marta Visita");
  // (Cada corrida crea un residente nuevo, así que su lista solo tiene este pase.)

  // La visita abre el enlace en otro celular, sin cuenta.
  const contexto = await browser.newContext();
  const visita = await contexto.newPage();
  await visita.goto(`pase/#${token}`);
  await expect(
    visita.getByRole("heading", { level: 1, name: "Pase de visita: Marta Visita" }),
  ).toBeVisible();
  await expect(visita.getByText("Casa B-15")).toBeVisible();
  await expect(
    visita.getByRole("img", { name: "Código QR del pase para la casa B-15" }),
  ).toBeVisible();
  await contexto.close();

  // El residente lo revoca y la lista lo muestra.
  await page.getByRole("button", { name: "Cerrar" }).click();
  const fila = page
    .getByRole("list", { name: "Pases de visita" })
    .getByRole("listitem")
    .filter({ hasText: "Marta Visita" })
    .first();
  await fila.getByRole("button", { name: "Revocar el pase de Marta Visita" }).click();
  await fila.getByLabel("Motivo").fill("Se canceló la visita");
  await fila.getByRole("button", { name: "Confirmar revocación" }).click();
  await expect(page.getByText("Pase de Marta Visita revocado.")).toBeVisible();
  await expect(fila).toContainText("Revocado");
});

test("la garita valida y registra sin conexión, y al volver detecta el uso repetido", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "escritorio", "Usa varios celulares: se corre una sola vez.");
  test.setTimeout(120_000);

  const residente = await crearUsuario({ rol: "residente", nombre: "Anfitrión E2E", casa: "B-13" });
  await entrar(page, residente.correo, residente.contrasena);
  const visita = `Pedro ${Math.random().toString(36).slice(2, 7)}`;
  const token = await crearPaseDeVisita(page, visita);
  const paseId = idDelPase(token);

  // Dos celulares de la garita sincronizan con el pase ya creado.
  const garita1 = await abrirGarita(browser, "Guardia Uno E2E");
  const garita2 = await abrirGarita(browser, "Guardia Dos E2E");

  // Se cae el internet en la garita 1: valida la firma y registra igual.
  await garita1.contexto.setOffline(true);
  await expect(garita1.page.getByText("Sin conexión", { exact: true })).toBeVisible();
  await validarCodigo(garita1.page, token);
  const resultado = garita1.page.getByRole("region", { name: "Resultado del pase" });
  await expect(resultado.getByRole("alert")).toHaveText("Puede pasar");
  await expect(resultado).toContainText("B-13");
  await expect(resultado).toContainText(`Visita: ${visita}`);
  await resultado.getByRole("button", { name: "Registrar entrada" }).click();
  await expect(
    garita1.page.getByText("Entrada registrada: casa B-13. Se enviará al volver la conexión."),
  ).toBeVisible();
  await expect(garita1.page.getByText("1 registro pendiente de enviar")).toBeVisible();

  // El mismo celular no lo deja entrar otra vez (es de un solo uso).
  await validarCodigo(garita1.page, token);
  await expect(resultado.getByRole("alert")).toHaveText("No pasar");
  await expect(resultado).toContainText("ya se usó");
  await resultado.getByRole("button", { name: "Escanear otro" }).click();

  // La garita abre aunque se recargue sin internet.
  await garita1.page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await garita1.page.reload();
  await expect(
    garita1.page.getByRole("heading", { level: 1, name: "Escanear pase" }),
  ).toBeVisible();
  await expect(garita1.page.getByText("1 registro pendiente de enviar")).toBeVisible();

  // Vuelve el internet: el registro se envía solo.
  await garita1.contexto.setOffline(false);
  await expect(garita1.page.getByText("Todo enviado")).toBeVisible({ timeout: 20_000 });
  expect(await eventosDelPase(paseId)).toEqual([
    expect.objectContaining({ direccion: "entrada", sin_conexion: true, requiere_revision: false }),
  ]);

  // La garita 2 estuvo sin conexión todo ese tiempo y no sabe que ya se usó.
  await garita2.contexto.setOffline(true);
  await validarCodigo(garita2.page, token);
  const resultado2 = garita2.page.getByRole("region", { name: "Resultado del pase" });
  await expect(resultado2.getByRole("alert")).toHaveText("Puede pasar");
  await resultado2.getByRole("button", { name: "Registrar entrada" }).click();
  await expect(garita2.page.getByText("1 registro pendiente de enviar")).toBeVisible();
  await garita2.contexto.setOffline(false);
  await expect(garita2.page.getByText("Todo enviado")).toBeVisible({ timeout: 20_000 });

  // El servidor marca las dos entradas para revisión.
  await expect.poll(async () => (await eventosDelPase(paseId)).length).toBe(2);
  const eventos = await eventosDelPase(paseId);
  expect(eventos.every((e) => e.requiere_revision)).toBe(true);
  await garita1.contexto.close();
  await garita2.contexto.close();

  // La administración lo ve y cierra la revisión.
  const contexto = await browser.newContext();
  const oficina = await contexto.newPage();
  await entrarComoAdministracion(oficina, "Revisión Garita E2E");
  await oficina.getByRole("link", { name: "Garita" }).click();
  const porRevisar = oficina
    .getByRole("list", { name: "Movimientos por revisar" })
    .getByRole("listitem")
    .filter({ hasText: visita });
  await expect(porRevisar).toHaveCount(2);
  await expect(porRevisar.first()).toContainText("un solo uso usado más de una vez");
  await porRevisar
    .first()
    .getByRole("button", { name: "Marcar revisado el movimiento de la casa B-13" })
    .click();
  await porRevisar
    .first()
    .getByLabel("Qué se encontró")
    .fill("Entró dos veces: el residente lo confirmó");
  await porRevisar.first().getByRole("button", { name: "Guardar revisión" }).click();
  await expect(oficina.getByText("Revisión de la casa B-13 cerrada.")).toBeVisible();
  await expect(porRevisar).toHaveCount(1);
  await contexto.close();
});

test("el residente ve su propio pase de residente", async ({ page }) => {
  const residente = await crearUsuario({ rol: "residente", nombre: "Dueña E2E", casa: "A-02" });
  await entrar(page, residente.correo, residente.contrasena);
  await page.getByRole("link", { name: "Visitas" }).click();
  await page.getByRole("button", { name: "Mostrar mi pase" }).click();
  await expect(page.getByRole("img", { name: "Mi código QR de residente" })).toBeVisible();
  await expect(page.getByText(/^Vale hasta/)).toBeVisible();
});
