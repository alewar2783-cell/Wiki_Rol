import { expect, type Page, test } from "@playwright/test";
import { lobosSheetHref, person } from "./helpers";

// «Agregar dato»: el nombre y el valor alcanzan, sin entrar a «Editar». Lo propio se renombra y se quita ahí mismo.
// Y una ficha sin datos de combate se puede simular: lo que falta vale 0, con un aviso.
const run = Date.now().toString(36);

async function openLive(page: Page, href: string) {
  await page.goto(href);
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await page.waitForLoadState("networkidle");
}

const seen = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true }).filter({ visible: true });

async function addFact(page: Page, module: string, name: string, value: string) {
  await page
    .getByRole("button", { name: `Agregar dato a ${module}`, exact: true })
    .filter({ visible: true })
    .click();
  await seen(page, "Nombre").fill(name);
  await seen(page, "Valor").fill(value);
  await page
    .getByRole("button", { name: "Agregar", exact: true })
    .filter({ visible: true })
    .click();
}

async function removeFact(page: Page, name: string) {
  await seen(page, `Opciones de ${name}`).click();
  await page
    .getByRole("button", { name: `Quitar ${name}` })
    .filter({ visible: true })
    .click();
  await expect(page.getByLabel(name, { exact: true })).toHaveCount(0);
}

test.setTimeout(120_000);

test("Ana agrega altura y peso, les cambia el nombre y los quita, sin entrar a «Editar»", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  const href = await lobosSheetHref(gm, "Lyra");
  const ana = await person(browser, "ana@wiki.local");
  await openLive(ana, href);
  const height = `Altura ${run}`;
  const weight = `Peso ${run}`;
  await addFact(ana, "Identidad", height, "1,75 m");
  await expect(seen(ana, height)).toHaveValue("1,75 m");
  await addFact(ana, "Identidad", weight, "64");
  await expect(seen(ana, weight)).toHaveValue("64");

  // El GM también los ve, y le cambia el nombre a uno
  await openLive(gm, href);
  await expect(seen(gm, height)).toHaveValue("1,75 m");
  await seen(gm, `Opciones de ${weight}`).click();
  await seen(gm, "Nombre").fill(`Masa ${run}`);
  await gm.getByRole("button", { name: "Guardar", exact: true }).filter({ visible: true }).click();
  await expect(seen(ana, `Masa ${run}`)).toHaveValue("64");

  await removeFact(ana, height);
  await removeFact(ana, `Masa ${run}`);
});

test("en el celular, un dato de Información se agrega y queda a la vista", async ({ browser }) => {
  const gm = await person(browser, "gm@wiki.local");
  const href = await lobosSheetHref(gm, "Lyra");
  const ana = await person(browser, "ana@wiki.local");
  await ana.setViewportSize({ width: 390, height: 844 });
  await openLive(ana, href);
  await ana.getByRole("tab", { name: "Información", exact: true }).click();
  const age = `Edad ${run}`;
  await addFact(ana, "Trasfondo", age, "27");
  await expect(seen(ana, age)).toHaveValue("27");
  expect(await ana.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await removeFact(ana, age);
});

test("una ficha sin sus dados de combate igual se simula, con lo que falta en 0", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria/simulador");
  await gm.waitForLoadState("networkidle");
  const side = (index: number) =>
    gm
      .locator("section")
      .filter({ has: gm.getByLabel("Nombre del bando") })
      .nth(index);
  for (const index of [0, 1]) {
    await side(index).locator("select").selectOption({ label: "Lyra" });
    await side(index).getByRole("button", { name: "Agregar", exact: true }).click();
    await expect(side(index).getByText(/^En 0 en la ficha: /)).toBeVisible();
    await expect(side(index).getByText(/no puede lastimar a nadie/)).toBeVisible();
  }
  const start = gm.getByRole("button", { name: "Pelea única" });
  await expect(start).toBeEnabled();
  await start.click();
  await expect(gm.getByText(/La pelea termina/).first()).toBeVisible({ timeout: 20_000 });
});
