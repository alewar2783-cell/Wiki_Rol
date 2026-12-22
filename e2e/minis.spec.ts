import { type Browser, expect, type Page, test } from "@playwright/test";
import { openBar, openDice, showMinisTab } from "./helpers";

// Las mini-fichas (FM parte 5) de punta a punta, con los usuarios del seed: Ana juega a Lyra, Bruno a Tork y el GM
// administra. Cada flujo usa nombres propios (`run`) y borra lo suyo; si una corrida queda a medias, hay que
// recargar la base local. El seed trae tres cosas que Ana y Bruno nunca pueden recibir: el campo oculto del «Lobo gris»
// de Lyra, una mini-ficha suelta del GM y un modelo que no es público (todo inventado, todo con CANARIO-…).
const PASSWORD = "wiki-local-1234"; // solo existe en la base local (supabase/seed.sql)
const run = Date.now().toString(36);
const HIDDEN_FIELD = "CANARIO-9b2c4e71-campo";
const LOOSE_MINI = "CANARIO-5a1d8f30-suelta";
const HIDDEN_MODEL = "CANARIO-e4f60b92-modelo";
const NOT_FOUND = "Página no encontrada";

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

/** Apunta las respuestas que contengan alguno de los textos vigilados (se revisan al final). */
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

type Tab = "Estadísticas" | "Inventario" | "Habilidades" | "Mini-fichas";
const subpages = (page: Page) => page.getByRole("navigation", { name: "Subpáginas de la ficha" });

async function showTab(page: Page, tabName: Tab) {
  if (tabName === "Mini-fichas") {
    await showMinisTab(page);
    return;
  }
  await subpages(page).getByRole("button", { name: tabName, exact: true }).click();
  await expect(page.getByRole("tabpanel", { name: tabName })).toBeVisible();
}

/** Abre una ficha (de un personaje o de una mini-ficha) y espera a que esté en vivo. */
async function openSheet(page: Page, href: string, tabName: Tab = "Estadísticas") {
  await page.goto(href);
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await page.waitForLoadState("networkidle");
  await showTab(page, tabName);
}

async function saved(page: Page) {
  await expect(page.locator("[data-sheet-saving=no]")).toBeAttached();
}

const minisTab = (page: Page) => page.getByRole("tabpanel", { name: "Mini-fichas" });
const abilitiesTab = (page: Page) => page.getByRole("tabpanel", { name: "Habilidades" });
const active = (page: Page) => page.getByRole("region", { name: "Efectos activos" });
const life = (page: Page) =>
  page
    .getByRole("region", { name: "Recursos" })
    .getByRole("textbox", { name: "Vida", exact: true });
const cardOf = (page: Page, name: string) =>
  page.getByTestId("mini-card").filter({ hasText: name }).filter({ visible: true });

/** Crea una mini-ficha desde la pestaña Mini-fichas de la ficha abierta y devuelve la dirección de la suya. */
async function createMini(page: Page, name: string): Promise<string> {
  await showTab(page, "Mini-fichas");
  await minisTab(page).getByLabel("Nombre de la mini-ficha").fill(name);
  await minisTab(page).getByRole("button", { name: "Crear", exact: true }).click();
  const card = cardOf(page, name);
  await expect(card).toBeVisible({ timeout: 15_000 });
  const href = await card.getByRole("link").first().getAttribute("href");
  expect(href).toMatch(/\/w\/eldoria\/fichas\//);
  return href as string;
}

/** Abre el registro de la partida (si no estaba a la vista) y lo devuelve. */
async function openLog(page: Page) {
  const log = page.getByRole("region", { name: "Registro de la partida" });
  if (!(await log.isVisible())) await openDice(page);
  await expect(log).toBeVisible();
  return log;
}

async function panelOf(page: Page, name: string) {
  const panel = page.getByRole("complementary", { name, exact: true });
  await expect(panel).toBeVisible({ timeout: 15_000 });
  return panel;
}

async function createAbility(page: Page, name: string) {
  await abilitiesTab(page).getByRole("button", { name: "Nueva habilidad", exact: true }).click();
  await abilitiesTab(page).getByLabel("Nombre de la habilidad").fill(name);
  await abilitiesTab(page).getByRole("button", { name: "Crear", exact: true }).click();
  return panelOf(page, name);
}

async function addCost(panel: ReturnType<Page["getByRole"]>, resource: string, amount: string) {
  await panel.getByRole("button", { name: "Agregar costo", exact: true }).click();
  await panel.getByLabel("Qué se gasta", { exact: true }).selectOption({ label: resource });
  const box = panel.getByLabel("Cantidad", { exact: true });
  await box.fill(amount);
  await box.press("Enter");
  await expect(box).toHaveValue(amount);
}

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

let lyra = "";
let chispa = "";
let chispaHref = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  const gm = await person(browser, "gm@wiki.local");
  lyra = await sheetOf(gm, "Lyra");
  await gm.context().close();
  chispa = `Chispa ${run}`;
});

test("Mini-fichas 1. Ana crea una Invocación, le pone 2 rondas y se despide sola; la trae de vuelta desde «Despedidas»", async ({
  browser,
}) => {
  const ana = await person(browser, "ana@wiki.local");
  await openSheet(ana, lyra);
  chispaHref = await createMini(ana, chispa);

  // En su propia pantalla: baja la vida y le pone 2 rondas
  await openSheet(ana, chispaHref);
  await expect(life(ana)).toHaveValue("10");
  await openBar(ana, "Vida");
  await ana
    .getByRole("region", { name: "Recursos" })
    .getByRole("button", { name: "Restar a Vida" })
    .click();
  await expect(life(ana)).toHaveValue("9");
  await saved(ana);
  await ana.getByLabel("Duración", { exact: true }).selectOption("rounds");
  const rounds = ana.getByLabel("Cantidad de rondas", { exact: true });
  await expect(rounds).toBeVisible({ timeout: 15_000 });
  await rounds.fill("2");
  await rounds.press("Tab");
  await ana.waitForLoadState("networkidle");
  await expect(rounds).toHaveValue("2");

  // En la ficha de Lyra pasan dos rondas: la segunda la despide con su aviso
  await ana.getByRole("link", { name: "Volver a la ficha de Lyra" }).click();
  await expect(ana.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await showTab(ana, "Estadísticas");
  await active(ana).getByRole("button", { name: "Pasó una ronda" }).click();
  await expect(ana.getByText(`Terminó: ${chispa}.`)).toHaveCount(0);
  await active(ana).getByRole("button", { name: "Pasó una ronda" }).click();
  await expect(ana.getByText(`Terminó: ${chispa}.`)).toBeVisible({ timeout: 15_000 });

  // Despedida: sale de las vivas, y desde «Despedidas» vuelve
  await showTab(ana, "Mini-fichas");
  await ana.reload();
  await expect(ana.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await showTab(ana, "Mini-fichas");
  await minisTab(ana)
    .getByText(/^Despedidas \(\d+\)$/)
    .click();
  const card = cardOf(ana, chispa);
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Traer de vuelta" }).click();
  await expect(minisTab(ana).getByText(/^Despedidas \(/)).toHaveCount(0, { timeout: 15_000 });
  await expect(cardOf(ana, chispa)).toBeVisible();
  await expect(cardOf(ana, chispa).getByRole("button", { name: "Traer de vuelta" })).toHaveCount(0);
  await ana.context().close();
});

test("Mini-fichas 2. Ana tira desde la mini-ficha y Bruno ve «<nombre> (de Lyra)» en el registro", async ({
  browser,
}) => {
  const ana = await person(browser, "ana@wiki.local");
  const bruno = await person(browser, "bruno@wiki.local");
  await openSheet(ana, chispaHref);
  await ana.getByRole("button", { name: "Tirar Ataque" }).first().click();
  await bruno.goto(lyra);
  await bruno.waitForLoadState("networkidle");
  const log = await openLog(bruno);
  await expect(log.getByText(`${chispa} (de Lyra)`).first()).toBeVisible({ timeout: 15_000 });
  await bruno.context().close();
  await ana.context().close();
});

test("Mini-fichas 3. una habilidad de la mini-ficha cobra de su propia vida: Usar descuenta y Deshacer devuelve", async ({
  browser,
}) => {
  const name = `Mordisco ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  await openSheet(ana, chispaHref, "Habilidades");
  const panel = await createAbility(ana, name);
  await addCost(panel, "Vida", "2");
  await saved(ana);
  await panel.getByRole("link", { name: "Cerrar", exact: true }).click();
  await expect(panel).toHaveCount(0);

  await showTab(ana, "Estadísticas");
  await expect(life(ana)).toHaveValue("9");
  await showTab(ana, "Habilidades");
  await ana.getByRole("button", { name: `Usar ${name}`, exact: true }).click();
  await expect(ana.getByRole("status").filter({ hasText: `Usaste ${name}` })).toBeVisible();
  await showTab(ana, "Estadísticas");
  await expect(life(ana)).toHaveValue("7");

  await showTab(ana, "Habilidades");
  await abilitiesTab(ana).getByRole("button", { name: "Deshacer último uso" }).click();
  await showTab(ana, "Estadísticas");
  await expect(life(ana)).toHaveValue("9");

  // Limpieza: la habilidad se borra
  await showTab(ana, "Habilidades");
  await abilitiesTab(ana).getByRole("link", { name }).first().click();
  const open = await panelOf(ana, name);
  ana.once("dialog", (dialog) => dialog.accept());
  await open.getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(abilitiesTab(ana).getByRole("link", { name })).toHaveCount(0);
  await ana.context().close();
});

test("Mini-fichas 4. el GM reasigna la mini-ficha a Bruno: Ana ya no la encuentra y Bruno sí, y la borra", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  await openSheet(gm, chispaHref);
  await gm.getByLabel("Asignar a", { exact: true }).selectOption({ label: "Tork" });
  await gm.getByRole("button", { name: "Asignar a…", exact: true }).click();
  await expect(gm.getByRole("link", { name: "Volver a la ficha de Tork" })).toBeVisible({
    timeout: 15_000,
  });
  await gm.context().close();

  const ana = await person(browser, "ana@wiki.local");
  await ana.goto(chispaHref);
  await expect(ana.getByText(NOT_FOUND)).toBeVisible();
  await ana.goto(lyra);
  await ana.waitForLoadState("networkidle");
  await showTab(ana, "Mini-fichas");
  await expect(cardOf(ana, chispa)).toHaveCount(0);
  await ana.context().close();

  const bruno = await person(browser, "bruno@wiki.local");
  await openSheet(bruno, chispaHref);
  await expect(bruno.getByTestId("mini-header").getByLabel("Nombre", { exact: true })).toHaveValue(
    chispa,
  );
  bruno.once("dialog", (dialog) => dialog.accept());
  await bruno.getByRole("button", { name: "Borrar", exact: true }).click();
  await bruno.waitForURL((url) => !url.pathname.endsWith(chispaHref.split("/").pop() as string), {
    timeout: 15_000,
  });
  await bruno.goto(chispaHref);
  await expect(bruno.getByText(NOT_FOUND)).toBeVisible();
  await bruno.context().close();
});

test("Mini-fichas 5. Ana invoca un modelo público que creó el GM; el GM lo borra y la copia sigue", async ({
  browser,
}) => {
  const model = `Eco ${run}`;
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria/catalogo?tab=minifichas");
  await gm.waitForLoadState("networkidle");
  const form = gm.getByRole("form", { name: "Nuevo modelo" });
  await form.getByLabel("Nombre del modelo").fill(model);
  await form.getByRole("button", { name: "Crear modelo" }).click();
  const visible = gm.getByRole("checkbox", { name: `Visible para jugadores: ${model}` });
  await expect(visible).toBeVisible({ timeout: 15_000 });
  await visible.click();
  await expect(visible).toBeChecked();
  await gm.waitForLoadState("networkidle");

  const ana = await person(browser, "ana@wiki.local");
  await openSheet(ana, lyra, "Mini-fichas");
  await minisTab(ana).getByText("Invocar del catálogo").click();
  await minisTab(ana)
    .getByRole("button", { name: `Invocar ${model}` })
    .click();
  await ana.waitForURL((url) => url.pathname !== lyra, { timeout: 15_000 });
  await expect(ana.getByTestId("mini-header")).toBeVisible({ timeout: 15_000 });
  await expect(ana.getByTestId("mini-header").getByLabel("Nombre", { exact: true })).toHaveValue(
    model,
  );
  const copyHref = new URL(ana.url()).pathname;

  // El GM borra el modelo: la copia de Ana no cambia
  gm.once("dialog", (dialog) => dialog.accept());
  await gm.getByRole("button", { name: `Borrar el modelo ${model}` }).click();
  await expect(gm.getByRole("checkbox", { name: `Visible para jugadores: ${model}` })).toHaveCount(
    0,
    {
      timeout: 15_000,
    },
  );
  await ana.goto(copyHref);
  await expect(ana.getByTestId("mini-header").getByLabel("Nombre", { exact: true })).toHaveValue(
    model,
  );

  // Limpieza: Ana borra su copia
  ana.once("dialog", (dialog) => dialog.accept());
  await ana.getByRole("button", { name: "Borrar", exact: true }).click();
  await ana.waitForURL((url) => url.pathname !== copyHref, { timeout: 15_000 });
  await gm.context().close();
  await ana.context().close();
});

test("Mini-fichas 6. canario: Ana y Bruno nunca reciben lo oculto de las mini-fichas; el GM sí", async ({
  browser,
}) => {
  const markers = [HIDDEN_FIELD, LOOSE_MINI, HIDDEN_MODEL];

  // El GM (control): ve las tres cosas, y de paso se anotan las direcciones de la suelta y del modelo
  const gm = await person(browser, "gm@wiki.local");
  const gmFields = watchLeaks(gm, [HIDDEN_FIELD]);
  const gmLoose = watchLeaks(gm, [LOOSE_MINI]);
  const gmModel = watchLeaks(gm, [HIDDEN_MODEL]);
  await gm.goto("/w/eldoria/fichas");
  await gm.waitForLoadState("networkidle");
  const looseLink = gm.getByRole("link", { name: new RegExp(LOOSE_MINI) }).first();
  await expect(looseLink).toBeVisible({ timeout: 15_000 });
  const looseHref = (await looseLink.getAttribute("href")) as string;
  await gm.goto("/w/eldoria/catalogo?tab=minifichas");
  await gm.waitForLoadState("networkidle");
  const modelLink = gm.getByRole("link", { name: new RegExp(HIDDEN_MODEL) }).first();
  await expect(modelLink).toBeVisible({ timeout: 15_000 });
  const modelHref = (await modelLink.getAttribute("href")) as string;
  await openSheet(gm, lyra, "Mini-fichas");
  const wolfCard = cardOf(gm, "Lobo gris");
  await expect(wolfCard).toBeVisible();
  const wolfHref = (await wolfCard.getByRole("link").first().getAttribute("href")) as string;
  await openSheet(gm, wolfHref);
  await expect(gm.getByText(`Instinto ${HIDDEN_FIELD}`).first()).toBeVisible();
  expect((await gmFields()).length).toBeGreaterThan(0);
  expect((await gmLoose()).length).toBeGreaterThan(0);
  expect((await gmModel()).length).toBeGreaterThan(0);
  await gm.context().close();

  // Ana: ve al «Lobo gris» (con la vida 12/20) pero sin el campo oculto; lo suelto y el modelo, no existen para ella
  const ana = await person(browser, "ana@wiki.local");
  const anaLeaks = watchLeaks(ana, markers);
  await openSheet(ana, lyra, "Mini-fichas");
  const anaWolf = cardOf(ana, "Lobo gris");
  await expect(anaWolf).toBeVisible();
  await expect(anaWolf).toContainText("12/20");
  await openSheet(ana, wolfHref);
  await expect(life(ana)).toHaveValue("12");
  await expect(ana.getByText("Instinto")).toHaveCount(0);
  for (const href of [looseHref, modelHref]) {
    await ana.goto(href);
    await expect.soft(ana.getByText(NOT_FOUND), href).toBeVisible();
  }
  await ana.goto("/w/eldoria/fichas");
  await ana.waitForLoadState("networkidle");
  await ana.goto("/w/eldoria/catalogo?tab=minifichas");
  await ana.waitForLoadState("networkidle");
  expect(await anaLeaks()).toEqual([]);
  await ana.context().close();

  // Bruno: ninguna de las tres (el «Lobo gris» es de Lyra y su módulo de mini-fichas no es público)
  const bruno = await person(browser, "bruno@wiki.local");
  const brunoLeaks = watchLeaks(bruno, markers);
  await bruno.goto(lyra);
  await expect(bruno.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await bruno.waitForLoadState("networkidle");
  for (const href of [wolfHref, looseHref, modelHref]) {
    await bruno.goto(href);
    await expect.soft(bruno.getByText(NOT_FOUND), href).toBeVisible();
  }
  await bruno.goto("/w/eldoria/fichas");
  await bruno.waitForLoadState("networkidle");
  await bruno.goto("/w/eldoria/catalogo?tab=minifichas");
  await bruno.waitForLoadState("networkidle");
  expect(await brunoLeaks()).toEqual([]);
  await bruno.context().close();
});
