import { type Browser, expect, type Page, test } from "@playwright/test";

// Los efectos (FM parte 3) de punta a punta, con los usuarios del seed: Ana juega a Lyra, Bruno a Tork
// y el GM administra. Cada corrida usa nombres propios y borra lo suyo; si una queda a medias,
// `pnpm db:reset`. Lyra tiene FUE 16 (modificador 3).
const PASSWORD = "wiki-local-1234"; // solo existe en la base local (supabase/seed.sql)
const run = Date.now().toString(36);
// El estado oculto que el seed le puso a Lyra: ni él ni su nombre pueden llegarles a Ana ni a Bruno
const CANARY = "CANARIO-a7d2e1f5";

async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/panel");
}

async function person(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, email);
  return page;
}

/**
 * Apunta todas las respuestas que contengan alguno de los textos vigilados (se revisan al final).
 * Se leen al terminar cada petición: así el cuerpo ya llegó entero.
 */
function watchLeaks(page: Page, markers: string[]) {
  const leaks: string[] = [];
  const reads: Promise<void>[] = [];
  page.on("requestfinished", (request) => {
    reads.push(
      (async () => {
        const response = await request.response().catch(() => null);
        const body = await response?.text().catch(() => "");
        if (markers.some((marker) => body?.includes(marker)))
          leaks.push(`${response?.status()} ${request.url()}`);
      })(),
    );
  });
  return async () => {
    await Promise.all(reads);
    return leaks;
  };
}

function lobos(page: Page) {
  return page
    .getByRole("main")
    .locator("div")
    .filter({ has: page.getByText("Los Lobos", { exact: true }) })
    .filter({ has: page.getByRole("list") })
    .last();
}

/** La dirección de la ficha de un personaje de Los Lobos, vista por el GM. */
async function sheetOf(gm: Page, character: string): Promise<string> {
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  const row = lobos(gm).getByRole("listitem").filter({ hasText: character }).first();
  const create = row.getByRole("button", { name: /Crear ficha/ });
  if (await create.isVisible()) await create.click();
  const link = row.getByRole("link", { name: "Ficha", exact: true });
  await expect(link).toBeVisible({ timeout: 15_000 });
  const href = await link.getAttribute("href");
  expect(href).toMatch(/\/w\/eldoria\/fichas\//);
  return href as string;
}

const subpages = (page: Page) => page.getByRole("navigation", { name: "Subpáginas de la ficha" });

/** Abre la ficha en una de sus pestañas ("Estadísticas" o "Inventario"). */
async function openSheet(page: Page, href: string, tabName: "Estadísticas" | "Inventario") {
  await page.goto(href);
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await page.waitForLoadState("networkidle");
  await showTab(page, tabName);
}

async function showTab(page: Page, tabName: "Estadísticas" | "Inventario") {
  await subpages(page).getByRole("button", { name: tabName, exact: true }).click();
  await expect(page.getByRole("tabpanel", { name: tabName })).toBeVisible();
}

const inventory = (page: Page) => page.getByRole("tabpanel", { name: "Inventario" });
const attributes = (page: Page) => page.getByRole("region", { name: "Atributos" });
const active = (page: Page) => page.getByRole("region", { name: "Efectos activos" });

async function saved(page: Page) {
  await expect(page.locator("[data-sheet-saving=no]")).toBeAttached();
}

function itemLink(page: Page, name: string) {
  return inventory(page).getByRole("table").getByRole("link", { name, exact: true });
}

function equip(page: Page, name: string) {
  return inventory(page).getByRole("checkbox", { name: `Equipar ${name}`, exact: true });
}

async function openPanel(page: Page, name: string) {
  await itemLink(page, name).click();
  const panel = page.getByRole("complementary", { name, exact: true });
  await expect(panel).toBeVisible({ timeout: 15_000 });
  return panel;
}

async function closePanel(page: Page, name: string) {
  const panel = page.getByRole("complementary", { name, exact: true });
  await panel.getByRole("link", { name: "Cerrar", exact: true }).click();
  await expect(panel).toHaveCount(0);
}

async function deleteItem(page: Page, name: string) {
  const panel = await openPanel(page, name);
  page.once("dialog", (dialog) => dialog.accept());
  await panel.getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(itemLink(page, name)).toHaveCount(0);
}

/** Agrega un renglón «STR · Sumar · valor» en el editor de efectos que esté a la vista. */
async function addLine(
  scope: ReturnType<Page["getByRole"]>,
  target: string,
  step: string,
  value: string,
) {
  await scope.getByRole("button", { name: "Agregar efecto", exact: true }).click();
  await scope.getByLabel("Número que cambia", { exact: true }).selectOption({ label: target });
  await scope.getByLabel("Tipo de efecto", { exact: true }).selectOption({ label: step });
  await scope.getByLabel("Valor", { exact: true }).fill(value);
  await scope.getByRole("button", { name: "Agregar", exact: true }).click();
}

/** Un anillo de Ana con «FUE sumar 2» (queda sin equipar). Deja a Ana en la pestaña Inventario. */
async function makeRing(ana: Page, href: string, name: string, value = "2") {
  await openSheet(ana, href, "Inventario");
  await inventory(ana).getByRole("button", { name: "Nuevo", exact: true }).click();
  await inventory(ana).getByLabel("Nombre del objeto").fill(name);
  await inventory(ana).getByRole("button", { name: "Crear", exact: true }).click();
  await expect(itemLink(ana, name)).toBeVisible();
  const panel = await openPanel(ana, name);
  const effects = panel.getByRole("region", { name: "Efectos", exact: true });
  await addLine(effects, "STR", "Sumar", value);
  await expect(effects.getByLabel("Valor del efecto sobre STR")).toHaveValue(value);
  await closePanel(ana, name);
}

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

let lyra = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  const gm = await person(browser, "gm@wiki.local");
  lyra = await sheetOf(gm, "Lyra");
  await gm.context().close();
});

test("Efectos 1. Ana crea un anillo con «FUE sumar 2», lo equipa y sube la FUE y su modificador", async ({
  browser,
}) => {
  const name = `Anillo ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  await makeRing(ana, lyra, name);

  // Sin equipar, no cambia nada
  await showTab(ana, "Estadísticas");
  await expect(attributes(ana).getByLabel("STR", { exact: true })).toHaveValue("16");
  await expect(attributes(ana).getByLabel("Mod. STR", { exact: true })).toHaveValue("3");
  await expect(
    attributes(ana).getByRole("button", { name: "Ver cómo se calcula STR" }),
  ).toHaveCount(0);

  // Equipado: la base sigue siendo 16, el resultado 18 y el modificador, 4
  await showTab(ana, "Inventario");
  await equip(ana, name).click();
  await saved(ana);
  await showTab(ana, "Estadísticas");
  await expect(attributes(ana).getByLabel("STR", { exact: true })).toHaveValue("16");
  await expect(attributes(ana).getByText("→ 18")).toBeVisible();
  await expect(attributes(ana).getByLabel("Mod. STR", { exact: true })).toHaveValue("4");

  // El desglose muestra el anillo
  await attributes(ana).getByRole("button", { name: "Ver cómo se calcula STR" }).click();
  const dialog = ana.getByRole("dialog", { name: "Cómo se calcula STR" });
  await expect(dialog).toContainText(name);
  await expect(dialog).toContainText("Sumar");
  await expect(dialog.getByText("Resultado")).toBeVisible();
  await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  // Desequipado, vuelve
  await showTab(ana, "Inventario");
  await equip(ana, name).click();
  await saved(ana);
  await showTab(ana, "Estadísticas");
  await expect(attributes(ana).getByLabel("Mod. STR", { exact: true })).toHaveValue("3");
  await expect(
    attributes(ana).getByRole("button", { name: "Ver cómo se calcula STR" }),
  ).toHaveCount(0);

  await showTab(ana, "Inventario");
  await deleteItem(ana, name);
  await ana.context().close();
});

test("Efectos 2. un temporal de 2 rondas se apaga con dos toques de «Pasó una ronda»", async ({
  browser,
}) => {
  const name = `Bendición ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  await openSheet(ana, lyra, "Estadísticas");

  await active(ana).getByRole("button", { name: "Nuevo efecto temporal" }).click();
  const form = active(ana).getByRole("group", { name: "Nuevo efecto temporal" });
  await form.getByLabel("Nombre del efecto").fill(name);
  await form.getByLabel("Rondas", { exact: true }).fill("2");
  await addLine(form, "STR", "Sumar", "3");
  await form.getByRole("button", { name: "Crear", exact: true }).click();

  await expect(active(ana).getByText(name, { exact: true })).toBeVisible();
  await expect(active(ana).getByLabel(`Rondas de ${name}`)).toHaveValue("2");
  await expect(attributes(ana).getByText("→ 19")).toBeVisible();

  await active(ana).getByRole("button", { name: "Pasó una ronda" }).click();
  await expect(active(ana).getByLabel(`Rondas de ${name}`)).toHaveValue("1");
  await expect(attributes(ana).getByText("→ 19")).toBeVisible();

  await active(ana).getByRole("button", { name: "Pasó una ronda" }).click();
  await expect(active(ana).getByRole("status")).toHaveText(`Terminó: ${name}.`);
  await expect(attributes(ana).getByText("→ 19")).toHaveCount(0);
  await expect(attributes(ana).getByLabel("Mod. STR", { exact: true })).toHaveValue("3");
  await expect(active(ana).getByText("Terminados", { exact: true })).toBeVisible();

  // Terminado: se quita y no deja nada
  await active(ana)
    .getByRole("button", { name: `Quitar ${name}` })
    .click();
  await expect(active(ana).getByText(name, { exact: true })).toHaveCount(0);
  await ana.context().close();
});

test("Efectos 3. el GM cambia un paso de la receta y el número cambia", async ({ browser }) => {
  const name = `Sello ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  const gm = await person(browser, "gm@wiki.local");
  await makeRing(ana, lyra, name);
  await equip(ana, name).click();
  await saved(ana);
  await showTab(ana, "Estadísticas");
  await expect(attributes(ana).getByText("→ 18")).toBeVisible();

  const recipe = () =>
    gm
      .locator("section")
      .filter({ has: gm.getByRole("heading", { name: "Efectos", exact: true }) });
  try {
    await gm.goto("/w/eldoria/ajustes?s=reglas");
    await gm.waitForLoadState("networkidle");
    // «Sumar» ahora suma el doble
    const formula = recipe().getByLabel("Fórmula de Sumar", { exact: true });
    await formula.fill("@v + @x * 2");
    await recipe().getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(recipe().getByRole("status")).toHaveText("Receta guardada.");

    await ana.reload();
    await expect(ana.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
    await showTab(ana, "Estadísticas");
    await expect(attributes(ana).getByText("→ 20")).toBeVisible();
    // El desglose usa el nuevo valor
    await attributes(ana).getByRole("button", { name: "Ver cómo se calcula STR" }).click();
    await expect(ana.getByRole("dialog", { name: "Cómo se calcula STR" })).toContainText("20");
    await ana.getByRole("button", { name: "Cerrar", exact: true }).click();
  } finally {
    // La receta del mundo vuelve a la de fábrica, pase lo que pase
    await gm.goto("/w/eldoria/ajustes?s=reglas");
    await gm.waitForLoadState("networkidle");
    await recipe().getByRole("button", { name: "Restaurar la de fábrica" }).click();
    await recipe().getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(recipe().getByRole("status")).toHaveText("Receta guardada.");
  }

  await ana.reload();
  await expect(ana.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await showTab(ana, "Estadísticas");
  await expect(attributes(ana).getByText("→ 18")).toBeVisible();
  await showTab(ana, "Inventario");
  await deleteItem(ana, name);
  await gm.context().close();
  await ana.context().close();
});

test("Efectos canario. el estado oculto y su efecto nunca llegan a Ana ni a Bruno, y el GM sí los recibe", async ({
  browser,
}) => {
  const ana = await person(browser, "ana@wiki.local");
  const bruno = await person(browser, "bruno@wiki.local");
  const gm = await person(browser, "gm@wiki.local");
  const anaLeaks = watchLeaks(ana, [CANARY]);
  const brunoLeaks = watchLeaks(bruno, [CANARY]);
  const gmSeen = watchLeaks(gm, [CANARY]);

  // Cada quien recorre la ficha de Lyra: sus números, su inventario y el desglose de la FUE
  for (const page of [ana, bruno, gm]) {
    await page.goto(lyra);
    await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");
  }
  for (const page of [ana, gm]) {
    await showTab(page, "Inventario");
    await showTab(page, "Estadísticas");
  }

  // El estado oculto se ve como «Maldito» solo en la pantalla del GM (control)
  await expect(gm.getByText("Maldito", { exact: false }).first()).toBeAttached();
  await expect(ana.getByText("Maldito")).toHaveCount(0);
  await expect(bruno.getByText("Maldito")).toHaveCount(0);

  expect(await anaLeaks()).toEqual([]);
  expect(await brunoLeaks()).toEqual([]);
  // Control: el detector funciona (el GM sí recibe el estado oculto y su efecto)
  expect((await gmSeen()).length).toBeGreaterThan(0);

  for (const page of [ana, bruno, gm]) await page.context().close();
});
