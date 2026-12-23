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

test("Enlaces 2. una página por su dirección linda, por la vieja y al lado", async ({
  browser,
}) => {
  const ana = await person(browser, "ana@wiki.local");
  const title = (name: string) =>
    ana.getByRole("heading", { name, level: 1 }).filter({ visible: true });

  // La común a todo el mundo y la de una partida: por la linda y por la vieja, la barra queda en la linda
  for (const [name, pretty, old] of [
    ["Capitana Vesna", "/w/eldoria/p/capitana-vesna", "/w/eldoria/p/capitana-vesna-00000115"],
    [
      "Sesión 1: El camino al norte",
      "/w/eldoria/p/los-lobos/sesion-1-el-camino-al-norte",
      "/w/eldoria/p/e1d00000-0000-4000-8000-000000000121",
    ],
  ] as const) {
    for (const address of [pretty, old]) {
      await ana.goto(address);
      await expect(title(name)).toBeVisible({ timeout: 15_000 });
      await expect.poll(() => pathOf(ana)).toBe(pretty);
    }
  }

  // Al lado de otra página: abre ahí mismo, sin tocar la barra
  await openBeside(ana, "/w/eldoria/p/capitana-vesna");
  await ana.goto("/w/eldoria/p/aldric-iii");
  await expect(
    ana.locator('[data-panel="1"]').getByRole("heading", { name: "Capitana Vesna", level: 1 }),
  ).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => pathOf(ana)).toBe("/w/eldoria/p/aldric-iii");

  // Una página oculta y una inventada: la misma pantalla
  await ana.evaluate(() => localStorage.clear());
  for (const name of ["el-traidor-canario-b27d90e5-oculta", "nadie"]) {
    await ana.goto(`/w/eldoria/p/${name}`);
    await expect(ana.getByText(NOT_FOUND).filter({ visible: true }).first()).toBeVisible({
      timeout: 15_000,
    });
  }
  await ana.context().close();
});

test("Enlaces 3. al repetir un título avisa sin impedirlo, y la dirección deja elegir", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  const stamp = Date.now();
  const name = `Faro gemelo ${stamp}`;
  const pretty = `/w/eldoria/p/faro-gemelo-${stamp}`;
  const notice = gm.getByText("Ya tienes una página con este título").filter({ visible: true });

  for (const repeated of [false, true]) {
    await gm.goto("/w/eldoria/tableros");
    await gm
      .getByRole("toolbar", { name: "Crear", exact: true })
      .getByRole("button", { name: "Tarjeta", exact: true })
      .click();
    const menu = gm.getByRole("dialog", { name: "Tarjeta", exact: true });
    await menu.getByLabel("Buscar tipos").fill("faccion");
    await menu.getByRole("button", { name: "Facción" }).click();
    await menu.getByLabel("Título").fill(name);
    if (repeated) await expect(notice).toBeVisible();
    await menu.getByRole("button", { name: "Crear", exact: true }).click();
    await gm.waitForURL(/\/p\//);
    await expect(
      gm.getByRole("heading", { level: 1, name }).filter({ visible: true }),
    ).toBeVisible();
    // Sola se queda con la linda; repetida, con el código
    if (repeated) await expect(gm).toHaveURL(new RegExp(`${pretty}-[0-9a-f]{8}$`));
    else await expect.poll(() => pathOf(gm)).toBe(pretty);
  }

  await gm.goto(pretty);
  await expect(gm.getByRole("heading", { level: 1, name: "¿Cuál buscas?" })).toBeVisible();
  const choices = gm.getByRole("main").getByRole("link", { name }).filter({ visible: true });
  await expect(choices).toHaveCount(2);
  await choices.first().click();
  await expect(gm.getByRole("heading", { level: 1, name }).filter({ visible: true })).toBeVisible();
  await gm.context().close();
});
