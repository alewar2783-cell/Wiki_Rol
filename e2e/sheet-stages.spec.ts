import { expect, type Page, test } from "@playwright/test";
import { lobosSheetHref, person } from "./helpers";

// A10, segunda parte: el bloque «Etapas» de una pestaña propia y «Ancladas acá» en las notas de la ficha. Cada corrida
// usa nombres propios y borra lo suyo.
const run = Date.now().toString(36);

test.setTimeout(180_000);

const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
async function ready(page: Page) {
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await page.waitForLoadState("networkidle");
}
/** El acomodo se guarda solo, un instante después. */
const saved = (page: Page) =>
  expect(page.locator("[data-live-sheet]")).toHaveAttribute("data-sheet-saving", "no");

test("una invocación con etapas conserva las habilidades de las anteriores", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  const lyra = await lobosSheetHref(gm, "Lyra");
  await gm.context().close();
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto(lyra);
  await ready(ana);
  const name = `Brasa ${run}`;
  await ana
    .getByRole("tablist", { name: "Subpáginas de la ficha" })
    .getByRole("button", { name: /Pestaña/ })
    .click();
  await ana.getByLabel("Nombre de la pestaña").fill(name);
  await ana.getByRole("button", { name: "Crear", exact: true }).click();
  const panel = ana.getByRole("tabpanel", { name });
  await panel.getByRole("button", { name: "Editar pestaña" }).click();
  await panel.getByLabel("Agregar bloque").selectOption({ label: "Etapas" });
  const block = panel.getByRole("region", { name: "Etapas", exact: true });
  await block.getByLabel("Nombre de la etapa").fill("Chispa");
  await block.getByRole("button", { name: "Agregar habilidad" }).click();
  await block.getByLabel("Habilidad", { exact: true }).fill("Calentar");
  await block.getByRole("button", { name: "Agregar etapa" }).click();
  await block.getByLabel("Nombre de la etapa").fill("Hoguera");
  await block.getByRole("button", { name: "Agregar dato" }).click();
  await block.getByLabel("Dato", { exact: true }).fill("Vida");
  await block.getByLabel("Valor", { exact: true }).fill("12");
  await block.getByRole("button", { name: "Marcar como actual" }).click();
  await panel.getByRole("button", { name: "Listo" }).click();
  await ana.waitForLoadState("networkidle");

  await ana.reload();
  await ready(ana);
  await expect(block.getByRole("button", { name: /2\. Hoguera/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(block.getByRole("definition")).toHaveText("12");
  await expect(block.getByRole("listitem").filter({ hasText: "Calentar" })).toContainText(
    "Etapa 1",
  );

  await panel.getByRole("button", { name: "Editar pestaña" }).click();
  ana.on("dialog", (dialog) => void dialog.accept().catch(() => {}));
  await panel.getByRole("button", { name: `Borrar la pestaña ${name}` }).click();
  await expect(tab(ana, name)).toHaveCount(0);
  await ana.context().close();
});

test("lo que ancla el GM nace oculto y lo que ancla la jugadora le queda a mano", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  const lyra = await lobosSheetHref(gm, "Lyra");
  const ana = await person(browser, "ana@wiki.local");
  const pins = (page: Page) => page.getByRole("region", { name: "Ancladas acá" });
  const pin = async (page: Page, title: string) => {
    await pins(page).getByRole("button", { name: "Anclar algo" }).click();
    const picker = page.getByRole("dialog", { name: "Anclar algo" });
    await picker.getByRole("textbox").fill(title);
    await picker
      .getByRole("listitem")
      .filter({ hasText: title })
      .first()
      .getByRole("button")
      .click();
  };
  for (const page of [gm, ana]) {
    await page.goto(lyra);
    await ready(page);
    await tab(page, "Notas").click();
  }

  await pin(gm, "Capitana Vesna");
  await expect(pins(gm).getByText("Solo GM")).toBeVisible();
  await ana.reload();
  await ready(ana);
  await expect(pins(ana)).toBeVisible();
  await expect(pins(ana).getByRole("link")).toHaveCount(0);

  await pins(gm).getByRole("button", { name: "Mostrar «Capitana Vesna» al jugador" }).click();
  await expect(pins(gm).getByText("Solo GM")).toHaveCount(0);
  await ana.reload();
  await ready(ana);
  await expect(pins(ana).getByRole("link", { name: /Capitana Vesna/ })).toBeVisible();
  await expect(pins(ana).getByRole("button", { name: /Quitar el ancla/ })).toHaveCount(0);
  await pins(gm).getByRole("button", { name: "Quitar el ancla de «Capitana Vesna»" }).click();
  await expect(pins(gm).getByRole("link")).toHaveCount(0);

  await ana.reload();
  await ready(ana);
  await pin(ana, "Capitana Vesna");
  await saved(ana);
  await ana.reload();
  await ready(ana);
  await expect(pins(ana).getByRole("link", { name: /Capitana Vesna/ })).toBeVisible();
  await pins(ana).getByRole("button", { name: "Quitar el ancla de «Capitana Vesna»" }).click();
  await saved(ana);
  await expect(pins(ana).getByRole("link")).toHaveCount(0);
  await gm.context().close();
  await ana.context().close();
});
