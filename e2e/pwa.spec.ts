import { expect, test } from "@playwright/test";

// F12d: la app instalable (PWA), sin iniciar sesión: el manifest y los íconos que pide Chrome para ofrecer «Instalar»,
// y la pantalla de «sin conexión» que guarda el service worker (sin datos; las páginas guardadas las prueba
// offline.spec.ts).

test.describe("App instalable (PWA)", () => {
  test("el manifest tiene lo mínimo para instalar y sus íconos existen", async ({ request }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.status()).toBe(200);
    const manifest = await response.json();
    expect(manifest.name).toBe("Wiki Rol");
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");

    const sizes = (manifest.icons as { sizes: string; src: string }[]).map((icon) => icon.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    for (const icon of manifest.icons as { src: string }[]) {
      const image = await request.get(icon.src);
      expect(image.status()).toBe(200);
      expect(image.headers()["content-type"]).toMatch(/^image\/png/);
    }
  });

  test("la pantalla de sin conexión carga sin sesión", async ({ page }) => {
    await page.goto("/sin-conexion.html");
    await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible();
  });

  test("sin internet, abrir la web muestra la pantalla de sin conexión", async ({
    page,
    context,
  }) => {
    // El worker se registra desde cualquier pantalla; esperar a que esté activo y mandando
    await page.goto("/sin-conexion.html");
    await page.evaluate(() => navigator.serviceWorker.register("/sw.js"));
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
      .toBe(true);

    await context.setOffline(true);
    try {
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
  });
});
