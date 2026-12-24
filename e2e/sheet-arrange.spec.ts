import { expect, type Page, test } from "@playwright/test";
import { arrangeSheet, lobosSheetHref, openBar, openNow, person } from "./helpers";

// Acomodar la propia ficha: cambiar la forma de un recurso, sumar espacios por nivel y mover un módulo.
// Todo queda al recargar, y al final se deja como estaba (la base es compartida con las otras pruebas).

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

async function openLive(page: Page) {
  await page.goto(lyra);
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await openNow(page);
}

const saved = (page: Page) => expect(page.locator("[data-sheet-saving=yes]")).toHaveCount(0);

test("Vida pasa de barra a puntitos y sigue así al recargar", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  await openLive(ana);
  await openBar(ana, "Vida");
  const look = ana.getByRole("group", { name: "Cómo se ve" });
  await look.getByRole("button", { name: "Puntitos", exact: true }).click();
  await expect(ana.getByRole("checkbox", { name: "Vida: casilla 1", exact: true })).toBeVisible();
  await saved(ana);

  await openLive(ana);
  await expect(ana.getByRole("checkbox", { name: "Vida: casilla 1", exact: true })).toBeVisible();
  await expect(ana.getByRole("progressbar", { name: "Vida" })).toHaveCount(0);

  await openBar(ana, "Vida");
  await ana
    .getByRole("group", { name: "Cómo se ve" })
    .getByRole("button", { name: "Barra", exact: true })
    .click();
  await expect(ana.getByRole("progressbar", { name: "Vida" }).first()).toBeVisible();
  await saved(ana);
  await ana.context().close();
});

test("se crean espacios por nivel, una fila por nivel", async ({ browser }) => {
  const name = `Trucos ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  await openLive(ana);
  await ana.getByRole("button", { name: "Agregar recurso", exact: true }).first().click();
  const dialog = ana.getByRole("dialog", { name: "Agregar recurso" });
  await dialog.getByRole("button", { name: "Espacios por nivel", exact: true }).click();
  await dialog.getByLabel("De qué son (p. ej. Hechizos)").fill(name);
  await dialog.getByLabel("Espacios de nivel 1").fill("3");
  await dialog.getByLabel("Espacios de nivel 2").fill("2");
  await dialog.getByLabel("Espacios de nivel 3").fill("");
  await dialog.getByRole("button", { name: "Agregar espacios", exact: true }).click();
  await expect(
    ana.getByRole("checkbox", { name: `${name} nivel 1: casilla 3`, exact: true }),
  ).toBeChecked();
  await expect(
    ana.getByRole("checkbox", { name: `${name} nivel 2: casilla 2`, exact: true }),
  ).toBeChecked();
  await saved(ana);

  await openLive(ana);
  await expect(
    ana.getByRole("checkbox", { name: `${name} nivel 2: casilla 2`, exact: true }),
  ).toBeVisible();
  for (const level of [1, 2]) {
    const label = `${name} nivel ${level}`;
    await openBar(ana, label);
    await ana.getByRole("button", { name: `Cambiar la barra ${label}` }).click();
    ana.once("dialog", (confirm) => confirm.accept());
    await ana.getByRole("button", { name: `Quitar ${label}` }).click();
    await expect(
      ana.getByRole("checkbox", { name: `${label}: casilla 1`, exact: true }),
    ).toHaveCount(0);
  }
  await ana.context().close();
});

test("un módulo se mueve y queda movido al recargar", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  await openLive(ana);
  await ana.getByRole("tab", { name: "Estadísticas" }).click();
  await arrangeSheet(ana);
  const panel = ana.getByRole("tabpanel").filter({ visible: true });
  const toolbars = panel.getByRole("group", { name: /^Acomodar / });
  await expect(toolbars.nth(1)).toBeVisible();
  const second = (await toolbars.nth(1).getAttribute("aria-label"))!.replace("Acomodar ", "");
  await ana.getByRole("button", { name: `Subir ${second}`, exact: true }).click();
  await expect(toolbars.first()).toHaveAttribute("aria-label", `Acomodar ${second}`);
  await saved(ana);

  await openLive(ana);
  await ana.getByRole("tab", { name: "Estadísticas" }).click();
  await arrangeSheet(ana);
  await expect(toolbars.first()).toHaveAttribute("aria-label", `Acomodar ${second}`);
  await ana.getByRole("button", { name: `Bajar ${second}`, exact: true }).click();
  await expect(toolbars.nth(1)).toHaveAttribute("aria-label", `Acomodar ${second}`);
  await saved(ana);
  await ana.context().close();
});
