import { defineConfig, devices } from "@playwright/test";

// Tests de punta a punta (e2e): un navegador de verdad usa la app como lo haría una persona.
// En local usa el servidor de desarrollo (o el que ya tengas abierto); en CI, la app compilada.
// `pnpm verificar` corre los e2e contra la app compilada y un Supabase de pruebas, en su propio puerto
// (nunca el 3000: ahí puede estar tu `pnpm dev` apuntando a tu base real).
const verificar = process.env.E2E_APP_COMPILADA === "1";
const puerto = Number(process.env.E2E_PUERTO ?? 3000);
const baseURL = `http://localhost:${puerto}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  // Con varias personas a la vez, la app puede tardar unos segundos en volver a pedir una ficha
  expect: { timeout: 20_000 },
  use: {
    baseURL,
    // En CI la traza solo se graba al reintentar: grabar todas llenó el disco del runner (ENOSPC)
    trace: process.env.CI ? "on-first-retry" : "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: verificar ? `pnpm start -p ${puerto}` : process.env.CI ? "pnpm start" : "pnpm dev",
    url: baseURL,
    reuseExistingServer: !process.env.CI && !verificar,
    timeout: 120_000,
  },
});
