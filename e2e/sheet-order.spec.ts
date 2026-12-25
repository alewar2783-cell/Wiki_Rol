import { expect, type Locator, type Page, test } from "@playwright/test";
import { arrangeSheet, lobosSheetHref, person } from "./helpers";

// Ordenar la ficha a mano: arrastrar las tarjetas del Resumen, sacar una de la vista, ordenar los objetos y
// volver al orden original. Al final queda como estaba (la base es compartida con las otras pruebas).

const run = Date.now() % 100000;
test.setTimeout(120_000);
test.describe.configure({ mode: "serial" });

let lyra = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  const gm = await person(browser, "gm@wiki.local");
  lyra = await lobosSheetHref(gm, "Lyra");
  await gm.context().close();
});

const panel = (page: Page) => page.getByRole("tabpanel").filter({ visible: true });
const saved = (page: Page) => expect(page.locator("[data-sheet-saving=yes]")).toHaveCount(0);

async function open(page: Page, tab: string) {
  await page.goto(lyra);
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await page.getByRole("tab", { name: tab }).click();
}

const rows = (page: Page, kind: string) =>
  panel(page)
    .locator(`[data-sort-list=${kind}]`)
    .filter({ visible: true })
    .first()
    .locator(":scope > [data-sort-row]");
const order = (list: Locator) =>
  list.evaluateAll((all) => all.map((one) => one.getAttribute("data-sort-row")));

/** Arrastra por el asa con el ratón, en varios pasos como una mano. */
async function drag(page: Page, handle: Locator, target: Locator, side: "start" | "end") {
  await target.scrollIntoViewIfNeeded();
  const from = (await handle.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    to.x + (side === "start" ? 6 : to.width - 6),
    to.y + (side === "start" ? 6 : to.height - 6),
    { steps: 8 },
  );
  await expect(target).toHaveAttribute("data-sort-drop", side === "start" ? /before$/ : /after$/);
  await page.mouse.up();
}

test("las tarjetas del Resumen se arrastran, se sacan y vuelven", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  // Alta: que la primera tarjeta y la última se vean a la vez, tenga lo que tenga la ficha
  await ana.setViewportSize({ width: 1280, height: 1600 });
  await open(ana, "Resumen");
  await expect(ana.getByRole("button", { name: /^Mover / })).toHaveCount(0);
  await arrangeSheet(ana);
  const cards = rows(ana, "card");
  await expect(cards.nth(1)).toBeVisible();
  const before = await order(cards);
  const handle = cards.last().getByRole("button", { name: /^Mover / });
  await drag(ana, handle, cards.first(), "start");
  const after = [before.at(-1), ...before.slice(0, -1)];
  await expect.poll(() => order(cards)).toEqual(after);
  await saved(ana);

  // Sigue así al recargar, también sin «Editar»
  await open(ana, "Resumen");
  const labels = panel(ana).locator("[data-sort-list=card] > div button");
  await expect(labels.first()).toBeVisible();
  await arrangeSheet(ana);
  await expect.poll(() => order(cards)).toEqual(after);

  await ana.getByRole("button", { name: "Sacar Estadísticas del Resumen" }).click();
  await expect.poll(() => order(cards)).toEqual(after.filter((one) => one !== "stats"));
  await ana.getByRole("button", { name: "Volver a mostrar Estadísticas" }).click();
  await expect.poll(() => order(cards)).toEqual(after);

  ana.once("dialog", (confirm) => confirm.accept());
  await panel(ana).getByRole("button", { name: "Volver al orden original" }).click();
  await expect.poll(() => order(cards)).toEqual(before);
  await saved(ana);
  await ana.context().close();
});

test("los objetos se ordenan con el teclado y una columna no pierde ese orden", async ({
  browser,
}) => {
  const ana = await person(browser, "ana@wiki.local");
  await open(ana, "Inventario");
  const names = [`Aaa ${run}`, `Bbb ${run}`];
  for (const name of names) {
    await panel(ana).getByRole("button", { name: "Nuevo", exact: true }).click();
    await panel(ana).getByLabel("Nombre del objeto").fill(name);
    await ana.keyboard.press("Enter");
    await expect(ana.getByRole("link", { name, exact: true }).first()).toBeAttached();
    await open(ana, "Inventario");
  }
  await arrangeSheet(ana);
  await panel(ana).getByRole("searchbox").fill(String(run));
  const items = rows(ana, "item");
  await expect(items).toHaveCount(2);
  // Por su nombre: mirando por una columna no hay asas ni filas que se muevan
  const shownNames = () => panel(ana).getByRole("table").getByRole("link").allInnerTexts();
  const [first, second] = names;
  await items
    .first()
    .getByRole("button", { name: /^Mover / })
    .press("ArrowDown");
  await expect.poll(() => shownNames()).toEqual([second, first]);
  await panel(ana)
    .getByRole("columnheader", { name: "Objeto" })
    .getByRole("button")
    .first()
    .click();
  await expect.poll(() => shownNames()).toEqual([first, second]);
  await expect(panel(ana).getByRole("button", { name: /^Mover / })).toHaveCount(0);
  await panel(ana).getByRole("button", { name: "Mi orden" }).click();
  await expect.poll(() => shownNames()).toEqual([second, first]);
  ana.once("dialog", (confirm) => confirm.accept());
  await panel(ana).getByRole("button", { name: "Volver al orden original" }).click();
  await expect.poll(() => shownNames()).toEqual([first, second]);
  await saved(ana);
  await ana.context().close();
});
