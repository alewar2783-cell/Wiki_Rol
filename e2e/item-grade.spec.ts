import { type Browser, devices, expect, type Page, test } from "@playwright/test";
import { editData, lobosSheetHref, person, closePart } from "./helpers";

// La categoría de 1 a 10 de los objetos: el GM marca en el molde qué tipos la llevan, Ana la pone en
// su ficha, y se lee en la tabla, en el panel y en el celular. Todo inventado.
const run = Date.now().toString(36);
const kind = `Reliquia ${run}`;
const unused = `Orbe ${run}`;
const name = `Colgante ${run}`;

const tab = (page: Page) => page.getByRole("tabpanel", { name: "Inventario" });
const saved = (page: Page) => expect(page.locator("[data-sheet-saving=yes]")).toHaveCount(0);

async function openInventory(page: Page, href: string) {
  await page.goto(href);
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await page
    .getByRole("tablist", { name: "Subpáginas de la ficha" })
    .getByRole("tab", { name: "Inventario", exact: true })
    .click();
  await expect(tab(page)).toBeVisible();
}

/** Ana en un celular: misma cuenta, pantalla angosta y táctil. */
async function phone(browser: Browser, from: Page): Promise<Page> {
  const { viewport, isMobile, hasTouch } = devices["iPhone 13"];
  const context = await browser.newContext({
    viewport,
    isMobile,
    hasTouch,
    storageState: await from.context().storageState(),
  });
  return context.newPage();
}

test("el GM marca un tipo con categoría y Ana le pone 3,5 a su reliquia", async ({ browser }) => {
  test.setTimeout(120_000);
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria/ajustes?s=moldes");
  await gm.waitForLoadState("networkidle");
  const row = gm.getByRole("listitem").filter({ hasText: "Predeterminada" }).first();
  await row.getByRole("button", { name: /^Editar / }).click();
  const lists = row.getByRole("region", { name: "Listas de objetos" });
  const types = lists.getByLabel("Tipos", { exact: true });
  await types.fill(`${await types.inputValue()}\n${kind}\n${unused}`);
  await types.blur();
  await lists.getByRole("checkbox", { name: kind, exact: true }).check();
  await lists.getByRole("checkbox", { name: unused, exact: true }).check();
  await row.getByRole("button", { name: "Guardar plantilla" }).click();
  await expect(row.getByText("Guardado. Las fichas no cambian")).toBeVisible();

  // Sin aplicar el molde, la ficha ya lo toma
  const ana = await person(browser, "ana@wiki.local");
  const lyra = await lobosSheetHref(gm, "Lyra");
  await openInventory(ana, lyra);
  await tab(ana).getByRole("button", { name: "Nuevo", exact: true }).click();
  await tab(ana).getByLabel("Nombre del objeto").fill(name);
  await tab(ana).getByRole("button", { name: "Crear", exact: true }).click();
  const link = (page: Page) =>
    tab(page).getByRole("table").getByRole("link", { name, exact: true });
  await link(ana).click();
  const panel = ana.getByRole("article", { name, exact: true });
  await editData(panel);

  // El campo aparece recién con el tipo que la lleva
  const grade = panel.getByLabel("Categoría (1 a 10)", { exact: true });
  await expect(grade).toHaveCount(0);
  await panel.getByRole("checkbox", { name: kind, exact: true }).click();
  await grade.fill("3,5");
  await grade.blur();
  await panel.getByLabel("Usos", { exact: true }).fill("4");
  await panel.getByLabel("Usos", { exact: true }).blur();
  await saved(ana);
  await grade.fill("11");
  await grade.blur();
  await expect(panel.getByRole("alert")).toContainText("La categoría va de 1 a 10");

  // Al recargar queda la buena, y se lee junto al tipo (con la ficha a lo ancho, la tabla muestra esa columna)
  await closePart(ana, name);
  await openInventory(ana, lyra);
  const line = tab(ana)
    .getByRole("row")
    .filter({ has: ana.getByRole("link", { name, exact: true }) });
  await expect(line.getByText(`${kind} 3,5`).filter({ visible: true })).toBeVisible();

  // En el celular, los usos y el tipo van debajo del nombre
  const small = await phone(browser, ana);
  await openInventory(small, lyra);
  const smallLine = tab(small)
    .getByRole("listitem")
    .filter({ has: small.getByRole("link", { name, exact: true }) });
  await expect(smallLine.getByText("4 usos").filter({ visible: true })).toBeVisible();
  await expect(smallLine.getByText(`${kind} 3,5`).filter({ visible: true })).toBeVisible();

  // Un compañero que mira la ficha no se entera de los tipos que nadie usa
  const bruno = await person(browser, "bruno@wiki.local");
  const received: string[] = [];
  bruno.on("response", async (response) => {
    received.push(await response.text().catch(() => ""));
  });
  await bruno.goto(lyra);
  await expect(bruno.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await bruno.waitForLoadState("networkidle");
  expect(received.join("\n")).not.toContain(unused);

  // Limpieza
  await openInventory(ana, lyra);
  await link(ana).click();
  ana.once("dialog", (dialog) => dialog.accept());
  await panel.getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(link(ana)).toHaveCount(0);
  for (const page of [gm, ana, small, bruno]) await page.context().close();
});
