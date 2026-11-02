import { defineConfig, devices } from "@playwright/test";

// Tests de punta a punta (e2e): un navegador de verdad usa la app como lo haría una persona.
// En local usa el servidor de desarrollo (o el que ya tengas abierto); en CI, la app compilada.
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
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: process.env.CI ? "pnpm start" : "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
