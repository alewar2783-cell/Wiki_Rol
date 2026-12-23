import { expect, type Page, test } from "@playwright/test";
import { person, showMinisTab } from "./helpers";

// Enlaces lindos (T11): una ficha y una página se abren por su dirección linda, por la vieja (con código) y en un panel al
// lado; lo oculto responde igual que lo que no existe. Datos de supabase/seed.sql.
const ANA = "aaaaaaaa-0000-4000-8000-000000000002";
const NOT_FOUND = "Página no encontrada";

const pathOf = (page: Page) => new URL(page.url()).pathname;

/** Deja `href` abierto en un panel al lado de lo que se abra. */
async function openBeside(page: Page, href: string) {
  await page.evaluate(
    ([key, side]) => localStorage.setItem(key!, JSON.stringify({ side: [side], active: 1 })),
    [`wiki:mesa:${ANA}:eldoria`, href],
  );
}

test("Enlaces 1. una ficha por su dirección linda, por la vieja y al lado", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  const pretty = "/w/eldoria/fichas/los-lobos/lyra";
  const sheet = ana.getByRole("heading", { name: "Lyra", level: 1 }).filter({ visible: true });

  await ana.goto("/w/eldoria/personajes");
  const card = ana.locator('main a[href*="/fichas/"]').filter({ hasText: "Lyra", visible: true });
  const code = await card.first().getAttribute("href");
  expect(code).toMatch(/\/fichas\/[0-9a-f-]{36}$/);

  // Por la linda; y otra vez al recargar
  await ana.goto(pretty);
  await expect(sheet).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => pathOf(ana)).toBe(pretty);
  await ana.reload();
  await expect(sheet).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => pathOf(ana)).toBe(pretty);

  // Por la vieja (un enlace de la app); «Atrás» y «Adelante» la vuelven a mostrar igual
  await ana.goto("/w/eldoria/personajes");
  await card.first().click();
  await expect(sheet).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => pathOf(ana)).toBe(pretty);
  await ana.goBack();
  await ana.goForward();
  await expect(sheet).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => pathOf(ana)).toBe(pretty);

  // Al lado de otra ficha (la de una mini, que conserva el código): abre ahí mismo, sin tocar la barra
  await showMinisTab(ana);
  const wolf = await ana
    .getByTestId("mini-card")
    .filter({ hasText: "Lobo gris", visible: true })
    .locator('a[href*="/fichas/"]')
    .first()
    .getAttribute("href");
  await openBeside(ana, pretty);
  await ana.goto(wolf!);
  const side = ana.locator('[data-panel="1"]');
  await expect(side.getByRole("heading", { name: "Lyra", level: 1 })).toBeVisible({
    timeout: 15_000,
  });
  expect(pathOf(ana)).toBe(wolf);

  // Un personaje oculto del GM y uno inventado: la misma pantalla
  await ana.evaluate(() => localStorage.clear());
  for (const name of ["canario-sin-jugador", "nadie"]) {
    await ana.goto(`/w/eldoria/fichas/los-lobos/${name}`);
    await expect(ana.getByText(NOT_FOUND).filter({ visible: true }).first()).toBeVisible({
      timeout: 15_000,
    });
  }
  await ana.context().close();
});
