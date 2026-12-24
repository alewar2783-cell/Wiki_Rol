import { type Browser, expect, type Page, test } from "@playwright/test";
import { closePart, editData, lobosSheetHref, partPanel } from "./helpers";

// Las pestañas de la ficha: la habilidad u objeto abierto va en otro panel, al lado, y las pestañas propias
// tienen páginas de verdad. Cada corrida usa nombres propios y borra lo suyo.
const PASSWORD = "wiki-local-1234"; // solo existe en la base local (supabase/seed.sql)
const run = Date.now().toString(36);

async function person(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/panel");
  return page;
}

async function ready(page: Page) {
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await page.waitForLoadState("networkidle");
}

const tabs = (page: Page) => page.getByRole("tablist", { name: "Subpáginas de la ficha" });
const tab = (page: Page, name: string) => tabs(page).getByRole("tab", { name, exact: true });

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

let lyra = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  const gm = await person(browser, "gm@wiki.local");
  lyra = await lobosSheetHref(gm, "Lyra");
  await gm.context().close();
});

for (const kind of [
  {
    title: "una habilidad",
    from: "Habilidades",
    create: "Nueva habilidad",
    field: "Nombre de la habilidad",
    name: `Destello ${run}`,
    param: "habilidad",
  },
  {
    title: "un objeto",
    from: "Inventario",
    create: "Nuevo",
    field: "Nombre del objeto",
    name: `Brújula ${run}`,
    param: "objeto",
  },
]) {
  test(`${kind.title} se abre en un panel al lado, sobrevive a recargar y se cierra con su X`, async ({
    browser,
  }) => {
    const ana = await person(browser, "ana@wiki.local");
    await ana.goto(lyra);
    await ready(ana);
    await tab(ana, kind.from).click();
    const origin = ana.getByRole("tabpanel", { name: kind.from });
    await origin.getByRole("button", { name: kind.create, exact: true }).click();
    await origin.getByLabel(kind.field).fill(kind.name);
    await origin.getByRole("button", { name: "Crear", exact: true }).click();

    // La habilidad nueva se abre sola; el objeto, al tocarlo
    if (kind.param === "objeto") {
      await origin.getByRole("table").getByRole("link", { name: kind.name, exact: true }).click();
    }
    // Otro panel de la página, con la ficha al lado y la misma pestaña elegida
    const panel = partPanel(ana, kind.name);
    await expect(panel).toBeVisible({ timeout: 15_000 });
    await expect(panel).toHaveAttribute("data-panel", "1");
    await expect(tab(ana, kind.name)).toHaveCount(0);
    await expect(tab(ana, kind.from)).toHaveAttribute("aria-selected", "true");
    await expect(ana).not.toHaveURL(new RegExp(`/${kind.param}/`));

    // Moverse por la ficha no lo cierra, y al recargar sigue
    await tab(ana, "Estadísticas").click();
    await expect(panel).toBeVisible();
    await ana.reload();
    await ready(ana);
    await expect(panel).toBeVisible({ timeout: 15_000 });

    await closePart(ana, kind.name);
    await expect(tab(ana, "Estadísticas")).toHaveAttribute("aria-selected", "true");

    // Borrarlo cierra su panel
    await tab(ana, kind.from).click();
    await origin.getByRole("link", { name: kind.name, exact: true }).first().click();
    const article = ana.getByRole("article", { name: kind.name, exact: true });
    await expect(article).toBeVisible({ timeout: 15_000 });
    if (kind.param === "habilidad") await editData(article);
    ana.once("dialog", (dialog) => dialog.accept());
    await article.getByRole("button", { name: "Borrar", exact: true }).click();
    await expect(article).toHaveCount(0);
    await ana.context().close();
  });
}

test("una pestaña propia tiene una página con enlaces, que queda al recargar; un compañero no la ve", async ({
  browser,
}) => {
  const name = `Aliados ${run}`.slice(0, 40);
  const target = `Posada ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto(lyra);
  await ready(ana);
  await ana
    .locator("[data-sheet-tabs]")
    .getByRole("button", { name: /Pestaña/ })
    .click();
  await ana.getByLabel("Nombre de la pestaña").fill(target);
  await ana.getByRole("button", { name: "Crear", exact: true }).click();
  // La primera pestaña presta su página como destino del enlace
  await expect(ana.locator("[data-tab-page] [contenteditable=true]").first()).toBeVisible({
    timeout: 15_000,
  });

  await ana
    .locator("[data-sheet-tabs]")
    .getByRole("button", { name: /Pestaña/ })
    .click();
  await ana.getByLabel("Nombre de la pestaña").fill(name);
  await ana.getByRole("button", { name: "Crear", exact: true }).click();
  const panel = ana.getByRole("tabpanel", { name });
  const editor = panel.locator("[contenteditable=true]").first();
  await expect(editor).toBeVisible({ timeout: 15_000 });
  await editor.click();
  await ana.keyboard.type(`Nos reunimos en [[${target}`);
  await ana
    .getByRole("option", { name: new RegExp(target) })
    // («Ver al lado…» también tiene una opción con ese nombre)
    .filter({ visible: true })
    .first()
    .click();
  await expect(panel.getByText("Autoguardado", { exact: true })).toBeVisible({ timeout: 15_000 });

  await ana.reload();
  await ready(ana);
  await expect(panel.locator(".mention")).toContainText(target);

  const bruno = await person(browser, "bruno@wiki.local");
  await bruno.goto(lyra);
  await ready(bruno);
  await expect(tab(bruno, name)).toHaveCount(0);
  await expect(bruno.getByText(target)).toHaveCount(0);

  // Se borran las dos, con sus páginas
  for (const one of [name, target]) {
    await tab(ana, one).click();
    const own = ana.getByRole("tabpanel", { name: one });
    await own.getByRole("button", { name: "Editar pestaña" }).click();
    ana.on("dialog", (dialog) => void dialog.accept().catch(() => {}));
    await own.getByRole("button", { name: `Borrar la pestaña ${one}` }).click();
    await expect(tab(ana, one)).toHaveCount(0);
  }
  await ana.context().close();
  await bruno.context().close();
});
