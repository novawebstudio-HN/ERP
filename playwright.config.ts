import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Datos del Supabase local (los escribe `npm run supabase:entorno`).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

// Las pruebas e2e corren contra el build estático (out/), igual que en
// GitHub Pages, con la misma ruta base /ERP.
const rutaBase = process.env.NEXT_PUBLIC_RUTA_BASE ?? "/ERP";
const puerto = 4173;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${puerto}${rutaBase}/`,
    locale: "es-HN",
    timezoneId: "America/Tegucigalpa",
    trace: "off",
  },
  projects: [
    { name: "celular", use: { ...devices["Pixel 7"] } },
    { name: "escritorio", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: "node scripts/servir-estatico.mjs",
    url: `http://localhost:${puerto}${rutaBase}/`,
    reuseExistingServer: !process.env.CI,
    env: { NEXT_PUBLIC_RUTA_BASE: rutaBase, PUERTO: String(puerto) },
  },
});
