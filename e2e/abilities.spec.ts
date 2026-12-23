import { type Browser, expect, type Page, test } from "@playwright/test";
import {
  editData,
  lobosSheetHref,
  openDice,
  openNow,
  openPart,
  removeTemp,
  tempChip,
} from "./helpers";

// Las habilidades (FM parte 4) de punta a punta, con los usuarios del seed: Ana juega a Lyra, Bruno a Tork
// y el GM administra. Lyra tiene FUE 16 y un recurso «Maná» 10/10 que puede quedar en negativo. Cada corrida
// usa nombres propios y borra lo suyo; si una queda a medias, `pnpm db:reset`.
const PASSWORD = "wiki-local-1234"; // solo existe en la base local (supabase/seed.sql)
const run = Date.now().toString(36);
// La habilidad oculta que el seed le puso a Lyra: ni ella ni su nombre pueden llegarles a Ana ni a Bruno
const CANARY = "CANARIO-d3f7a1c8";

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

type Tab = "Estadísticas" | "Inventario" | "Habilidades";
const subpages = (page: Page) => page.getByRole("tablist", { name: "Subpáginas de la ficha" });

async function showTab(page: Page, tabName: Tab) {
  // (recursos, estados y atributos viven en «Ahora en juego», que arranca cerrado tras cada carga)
  await openNow(page);
  await subpages(page).getByRole("tab", { name: tabName, exact: true }).click();
  await expect(page.getByRole("tabpanel", { name: tabName })).toBeVisible();
}

/** Abre la ficha en una de sus pestañas. */
async function openSheet(page: Page, href: string, tabName: Tab) {
  await page.goto(href);
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await page.waitForLoadState("networkidle");
  await showTab(page, tabName);
}

const abilitiesTab = (page: Page) => page.getByRole("tabpanel", { name: "Habilidades" });
const attributes = (page: Page) => page.getByRole("region", { name: "Atributos" });
const active = (page: Page) => page.getByRole("region", { name: "Efectos de estado" });
const mana = (page: Page) => page.getByRole("progressbar", { name: "Maná" }).first();

async function saved(page: Page) {
  await expect(page.locator("[data-sheet-saving=no]")).toBeAttached();
}

function abilityLink(page: Page, name: string) {
  return abilitiesTab(page).getByRole("link", { name, exact: false }).filter({ hasText: name });
}

/** La tarjeta entera de la habilidad: el nombre es el enlace; los usos y el costo van aparte. */
function abilityCard(page: Page, name: string) {
  return abilitiesTab(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name }) })
    .first();
}

async function panelOf(page: Page, name: string) {
  const panel = page.getByRole("article", { name, exact: true });
  await expect(panel).toBeVisible({ timeout: 15_000 });
  return panel;
}

async function openAbility(page: Page, name: string) {
  await abilityLink(page, name).first().click();
  return panelOf(page, name);
}

async function closePanel(page: Page, name: string) {
  const panel = page.getByRole("article", { name, exact: true });
  await page.getByRole("link", { name: `Cerrar ${name}`, exact: true }).click();
  await expect(panel).toHaveCount(0);
}

/** Crea una habilidad desde la pestaña (que ya debe estar a la vista) y deja su panel abierto. */
async function createAbility(page: Page, name: string) {
  await abilitiesTab(page).getByRole("button", { name: "Nueva habilidad", exact: true }).click();
  await abilitiesTab(page).getByLabel("Nombre de la habilidad").fill(name);
  await abilitiesTab(page).getByRole("button", { name: "Crear", exact: true }).click();
  return panelOf(page, name);
}

/** Agrega un renglón «<número> · <tipo> · valor» en el editor de efectos que esté a la vista. */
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

/** Un costo de Maná con la cantidad dada. */
async function addManaCost(panel: ReturnType<Page["getByRole"]>, amount: string) {
  await openPart(panel, "Costo, usos y avisos");
  await panel.getByRole("button", { name: "Agregar costo", exact: true }).click();
  await panel.getByLabel("Qué se gasta", { exact: true }).selectOption({ label: "Maná" });
  const box = panel.getByLabel("Cantidad", { exact: true });
  await box.fill(amount);
  await box.press("Enter");
  await expect(box).toHaveValue(amount);
}

async function deleteAbility(page: Page, name: string) {
  const panel = await openAbility(page, name);
  await editData(panel);
  page.once("dialog", (dialog) => dialog.accept());
  await panel.getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(abilityLink(page, name)).toHaveCount(0);
}

/** Abre el registro de la partida (si no estaba a la vista) y lo devuelve. */
async function openLog(page: Page) {
  const log = page.getByRole("region", { name: "Registro de la partida" });
  if (!(await log.isVisible())) await openDice(page);
  await expect(log).toBeVisible();
  return log;
}

/** El estado de la política del mundo «Si no alcanza el costo». */
async function setPolicy(gm: Page, policy: "warn" | "block") {
  await gm.goto("/w/eldoria/ajustes?s=reglas");
  await gm.waitForLoadState("networkidle");
  const option = gm
    .getByRole("group", { name: "Si no alcanza el costo", exact: true })
    .getByRole("button", { name: policy === "warn" ? "Avisar" : "Bloquear", exact: true });
  await option.click();
  await expect(option).toHaveAttribute("aria-pressed", "true");
  await gm.waitForLoadState("networkidle");
}

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

let lyra = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  const gm = await person(browser, "gm@wiki.local");
  lyra = await lobosSheetHref(gm, "Lyra");
  await gm.context().close();
});

test("Habilidades 1. Ana crea «Bola de fuego» con costo de 3 de Maná, la usa y Bruno lo ve en el registro; Deshacer lo devuelve", async ({
  browser,
}) => {
  const name = `Bola de fuego ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  const bruno = await person(browser, "bruno@wiki.local");
  await openSheet(ana, lyra, "Habilidades");
  const panel = await createAbility(ana, name);
  await addManaCost(panel, "3");
  await saved(ana);
  await closePanel(ana, name);

  await showTab(ana, "Estadísticas");
  await expect(mana(ana)).toHaveAttribute("aria-valuenow", "10");
  await showTab(ana, "Habilidades");
  await ana.getByRole("button", { name: `Usar ${name}`, exact: true }).click();
  await expect(ana.getByRole("status").filter({ hasText: `Usaste ${name}` })).toBeVisible();
  await showTab(ana, "Estadísticas");
  await expect(mana(ana)).toHaveAttribute("aria-valuenow", "7");

  // Bruno, en la misma partida, ve el aviso del uso
  await bruno.goto(lyra);
  await bruno.waitForLoadState("networkidle");
  const log = await openLog(bruno);
  await expect(log.getByText(`Lyra usó ${name}`)).toBeVisible({ timeout: 15_000 });

  // Deshacer: el Maná vuelve y el aviso queda tachado
  await showTab(ana, "Habilidades");
  await abilitiesTab(ana).getByRole("button", { name: "Deshacer último uso" }).click();
  await showTab(ana, "Estadísticas");
  await expect(mana(ana)).toHaveAttribute("aria-valuenow", "10");
  await bruno.reload();
  await bruno.waitForLoadState("networkidle");
  const again = await openLog(bruno);
  await expect(again.locator("s", { hasText: `Lyra usó ${name}` })).toBeVisible({
    timeout: 15_000,
  });
  await expect(again.getByText("deshecho").first()).toBeVisible();

  await showTab(ana, "Habilidades");
  await deleteAbility(ana, name);
  await bruno.context().close();
  await ana.context().close();
});

test("Habilidades 2. un costo que deja el Maná en negativo pide confirmar; con la política «bloquear», no deja", async ({
  browser,
}) => {
  const name = `Cataclismo ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  const gm = await person(browser, "gm@wiki.local");
  await openSheet(ana, lyra, "Habilidades");
  const panel = await createAbility(ana, name);
  await addManaCost(panel, "12");
  await saved(ana);
  await closePanel(ana, name);

  try {
    // Avisar: 10 − 12 queda en −2, y la persona decide
    await ana.getByRole("button", { name: `Usar ${name}`, exact: true }).click();
    const dialog = ana.getByRole("dialog", { name: "Confirmar el uso" });
    await expect(dialog).toContainText("¿Usar igual?");
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await showTab(ana, "Estadísticas");
    await expect(mana(ana)).toHaveAttribute("aria-valuenow", "10");

    await showTab(ana, "Habilidades");
    await ana.getByRole("button", { name: `Usar ${name}`, exact: true }).click();
    await ana
      .getByRole("dialog", { name: "Confirmar el uso" })
      .getByRole("button", { name: "Usar", exact: true })
      .click();
    await showTab(ana, "Estadísticas");
    await expect(mana(ana)).toHaveAttribute("aria-valuenow", "-2");

    await showTab(ana, "Habilidades");
    await abilitiesTab(ana).getByRole("button", { name: "Deshacer último uso" }).click();
    await showTab(ana, "Estadísticas");
    await expect(mana(ana)).toHaveAttribute("aria-valuenow", "10");

    // Bloquear: el GM cambia la política y ya no se puede usar
    await setPolicy(gm, "block");
    await ana.reload();
    await expect(ana.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
    await showTab(ana, "Habilidades");
    await ana.getByRole("button", { name: `Usar ${name}`, exact: true }).click();
    await expect(ana.getByRole("alert").first()).toBeVisible();
    await expect(ana.getByRole("dialog", { name: "Confirmar el uso" })).toHaveCount(0);
    await showTab(ana, "Estadísticas");
    await expect(mana(ana)).toHaveAttribute("aria-valuenow", "10");
  } finally {
    // La política vuelve a la de fábrica, pase lo que pase
    await setPolicy(gm, "warn");
  }

  await showTab(ana, "Habilidades");
  await deleteAbility(ana, name);
  await gm.context().close();
  await ana.context().close();
});

test("Habilidades 3. una pasiva con «FUE sumar 2» sube la FUE y su modificador mientras está activa", async ({
  browser,
}) => {
  const name = `Piel de roca ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  await openSheet(ana, lyra, "Habilidades");
  const panel = await createAbility(ana, name);
  await openPart(panel, "Efectos");
  const passive = panel.getByRole("region", { name: "Efectos pasivos", exact: true });
  await addLine(passive, "STR", "Sumar", "2");
  await expect(passive.getByLabel("Valor del efecto sobre STR")).toHaveValue("2");
  await saved(ana);
  await closePanel(ana, name);

  // Activa de entrada: la FUE base sigue en 16, el resultado es 18 y el modificador, 4
  await showTab(ana, "Estadísticas");
  await expect(attributes(ana).getByLabel("STR", { exact: true })).toHaveValue("16");
  await expect(attributes(ana).getByText("→ 18")).toBeVisible();
  await expect(attributes(ana).getByLabel("Mod. STR", { exact: true })).toHaveValue("4");
  await attributes(ana).getByRole("button", { name: "Ver cómo se calcula STR" }).click();
  await expect(ana.getByRole("dialog", { name: "Cómo se calcula STR" })).toContainText(name);
  await ana
    .getByRole("dialog", { name: "Cómo se calcula STR" })
    .getByRole("button", { name: "Cerrar", exact: true })
    .click();

  // Apagada, vuelve
  await showTab(ana, "Habilidades");
  const open = await openAbility(ana, name);
  await open.getByRole("checkbox", { name: "Activa", exact: true }).uncheck();
  await saved(ana);
  await closePanel(ana, name);
  await showTab(ana, "Estadísticas");
  await expect(attributes(ana).getByText("→ 18")).toHaveCount(0);
  await expect(attributes(ana).getByLabel("Mod. STR", { exact: true })).toHaveValue("3");

  await showTab(ana, "Habilidades");
  await deleteAbility(ana, name);
  await ana.context().close();
});

test("Habilidades 4. «Escudo mágico» crea un efecto temporal y se comporta según su modo: renovar, apilar y acumular", async ({
  browser,
}) => {
  const name = `Escudo mágico ${run}`;
  const effect = `Escudo ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  await openSheet(ana, lyra, "Habilidades");
  const panel = await createAbility(ana, name);
  await openPart(panel, "Efectos");
  const onUse = panel.getByRole("region", { name: "Al usar", exact: true });
  const nameBox = onUse.getByLabel("Nombre del efecto", { exact: true });
  await nameBox.fill(effect);
  await nameBox.press("Enter");
  await onUse.getByLabel("Dura", { exact: true }).selectOption({ label: "Rondas" });
  const rounds = onUse.getByLabel("Cantidad de rondas", { exact: true });
  await rounds.fill("3");
  await rounds.press("Enter");
  await addLine(onUse, "STR", "Sumar", "1");
  await expect(onUse.getByLabel("Valor del efecto sobre STR")).toHaveValue("1");
  await saved(ana);
  await closePanel(ana, name);

  const tapUse = () => ana.getByRole("button", { name: `Usar ${name}`, exact: true });
  const temps = () => tempChip(ana, effect);
  const setMode = async (mode: "Renovar" | "Apilar" | "Acumular") => {
    await showTab(ana, "Habilidades");
    const open = await openAbility(ana, name);
    await openPart(open, "Efectos");
    await open.getByLabel("Si ya está activo", { exact: true }).selectOption({ label: mode });
    await saved(ana);
    await closePanel(ana, name);
  };
  const clean = async () => {
    await showTab(ana, "Estadísticas");
    for (let left = await temps().count(); left > 0; left--) {
      await removeTemp(ana, effect);
      await expect(temps()).toHaveCount(left - 1);
    }
    await showTab(ana, "Habilidades");
  };

  try {
    // Renovar (el modo por defecto): el segundo uso vuelve a empezar la duración y no suma nada
    await tapUse().click();
    await showTab(ana, "Estadísticas");
    await expect(temps()).toContainText("3 t");
    await expect(attributes(ana).getByText("→ 17")).toBeVisible();
    await temps().click();
    await active(ana)
      .getByRole("button", { name: `Una ronda menos de ${effect}` })
      .click();
    await expect(temps()).toContainText("2 t");
    // (se cierra: al quitarlo después, tocarlo lo vuelve a abrir)
    await temps().click();
    await showTab(ana, "Habilidades");
    await tapUse().click();
    await showTab(ana, "Estadísticas");
    await expect(temps()).toHaveCount(1);
    await expect(temps()).toContainText("3 t");
    await expect(attributes(ana).getByText("→ 17")).toBeVisible();
    await clean();

    // Apilar: cada uso crea otro efecto aparte
    await setMode("Apilar");
    await tapUse().click();
    await expect(ana.getByRole("status").filter({ hasText: `Usaste ${name}` })).toBeVisible();
    await tapUse().click();
    await showTab(ana, "Estadísticas");
    await expect(temps()).toHaveCount(2);
    await expect(attributes(ana).getByText("→ 18")).toBeVisible();
    await clean();

    // Acumular: el segundo uso suma al que ya estaba
    await setMode("Acumular");
    await tapUse().click();
    await expect(ana.getByRole("status").filter({ hasText: `Usaste ${name}` })).toBeVisible();
    await tapUse().click();
    await showTab(ana, "Estadísticas");
    await expect(temps()).toHaveCount(1);
    await expect(attributes(ana).getByText("→ 18")).toBeVisible();
  } finally {
    await clean();
  }

  await deleteAbility(ana, name);
  await ana.context().close();
});

test("Habilidades 5. una favorita se usa desde la barra de la ficha, y a mano se le devuelven los usos", async ({
  browser,
}) => {
  const name = `Golpe certero ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  await openSheet(ana, lyra, "Habilidades");
  const panel = await createAbility(ana, name);
  await openPart(panel, "Costo, usos y avisos");
  const max = panel.getByLabel("Usos máximos", { exact: true });
  await max.fill("2");
  await max.press("Enter");
  await panel.getByLabel("Se recuperan", { exact: true }).selectOption({ label: "Al descansar" });
  await panel.getByRole("button", { name: `Marcar ${name} como favorita` }).click();
  await saved(ana);
  await closePanel(ana, name);
  await expect(abilityCard(ana, name)).toContainText("2/2");

  // La favorita aparece en la barra de la ficha y se usa desde ahí
  await showTab(ana, "Estadísticas");
  const favorites = ana.getByRole("region", { name: "Habilidades favoritas" });
  await expect(favorites).toBeVisible();
  await favorites.getByRole("button", { name: `Usar ${name}`, exact: true }).click();
  await expect(ana.getByRole("status").filter({ hasText: `Usaste ${name}` })).toBeVisible();
  await favorites.getByRole("button", { name: `Usar ${name}`, exact: true }).click();
  await showTab(ana, "Habilidades");
  await expect(abilityCard(ana, name)).toContainText("0/2");

  // Los usos se devuelven a mano, desde el panel
  const again = await openAbility(ana, name);
  await openPart(again, "Costo, usos y avisos");
  await again.getByRole("button", { name: "Un uso más" }).click();
  await again.getByRole("button", { name: "Un uso más" }).click();
  await saved(ana);
  await closePanel(ana, name);
  await expect(abilityCard(ana, name)).toContainText("2/2");

  await deleteAbility(ana, name);
  await ana.context().close();
});

test("Habilidades 6. el GM publica una habilidad en el catálogo y Ana la toma como una copia propia", async ({
  browser,
}) => {
  const name = `Rayo ${run}`;
  const gm = await person(browser, "gm@wiki.local");
  const ana = await person(browser, "ana@wiki.local");

  await gm.goto("/w/eldoria/catalogo?tab=habilidades");
  await gm.waitForLoadState("networkidle");
  await gm.getByRole("button", { name: "Nueva habilidad", exact: true }).click();
  await gm.getByLabel("Nombre de la habilidad").fill(name);
  await gm.getByRole("button", { name: "Crear", exact: true }).click();
  await panelOf(gm, name);
  await gm.getByRole("link", { name: `Cerrar ${name}`, exact: true }).click();

  // Sin publicar, Ana no la ve; publicada, sí
  await openSheet(ana, lyra, "Habilidades");
  await abilitiesTab(ana).getByRole("button", { name: "Del catálogo", exact: true }).click();
  await expect(ana.getByRole("button", { name: `Tomar ${name}` })).toHaveCount(0);
  const visible = gm.getByRole("checkbox", { name: `Visible para jugadores: ${name}` });
  await visible.click();
  await expect(visible).toBeChecked();
  await gm.waitForLoadState("networkidle");
  await ana.reload();
  await expect(ana.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await showTab(ana, "Habilidades");
  await abilitiesTab(ana).getByRole("button", { name: "Del catálogo", exact: true }).click();
  await ana.getByRole("button", { name: `Tomar ${name}` }).click();
  await expect(abilityLink(ana, name).first()).toBeVisible({ timeout: 15_000 });

  // La copia es de Ana: borrar la original no la toca
  gm.once("dialog", (dialog) => dialog.accept());
  await gm.getByRole("link", { name }).click();
  await panelOf(gm, name);
  await gm.getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(gm.getByRole("link", { name })).toHaveCount(0);
  await ana.reload();
  await expect(ana.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await showTab(ana, "Habilidades");
  await expect(abilityLink(ana, name).first()).toBeVisible();

  await deleteAbility(ana, name);
  await gm.context().close();
  await ana.context().close();
});

test("Habilidades canario. la habilidad oculta, su efecto y su uso nunca nombran la habilidad ante Ana ni Bruno, y el GM sí la recibe", async ({
  browser,
}) => {
  const hidden = `Susurro ${CANARY}-habilidad`;
  const ana = await person(browser, "ana@wiki.local");
  const bruno = await person(browser, "bruno@wiki.local");
  const gm = await person(browser, "gm@wiki.local");
  const anaLeaks = watchLeaks(ana, [CANARY]);
  const brunoLeaks = watchLeaks(bruno, [CANARY]);
  const gmSeen = watchLeaks(gm, [CANARY]);

  // Cada quien recorre la ficha de Lyra: sus números, su inventario y sus habilidades
  for (const page of [ana, bruno, gm]) {
    await page.goto(lyra);
    await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    // Un compañero puede no tener la pestaña (el módulo no es público): entra a ella solo si está
    if ((await subpages(page).getByRole("tab", { name: "Habilidades", exact: true }).count()) > 0)
      await showTab(page, "Habilidades");
  }
  for (const page of [ana, gm]) {
    await showTab(page, "Inventario");
    await showTab(page, "Estadísticas");
    await showTab(page, "Habilidades");
  }

  // La oculta se ve solo en la pantalla del GM (control); la visible, para todos
  await expect(abilityLink(gm, hidden).first()).toBeAttached();
  await expect(abilityLink(ana, "Chispa").first()).toBeVisible();
  await expect(ana.getByText("Susurro")).toHaveCount(0);
  await expect(bruno.getByText("Susurro")).toHaveCount(0);

  // El GM la usa: deja un efecto temporal que, para Ana, no nombra la habilidad
  await gm.getByRole("button", { name: `Usar ${hidden}`, exact: true }).click();
  await expect(gm.getByRole("status").filter({ hasText: "Usaste" })).toBeVisible();
  await ana.reload();
  await expect(ana.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await ana.waitForLoadState("networkidle");
  await showTab(ana, "Estadísticas");
  await expect(attributes(ana).getByText("→ 17")).toBeVisible({ timeout: 15_000 });
  await attributes(ana).getByRole("button", { name: "Ver cómo se calcula STR" }).click();
  const dialog = ana.getByRole("dialog", { name: "Cómo se calcula STR" });
  await expect(dialog).toContainText("Efecto");
  await expect(dialog).not.toContainText("Susurro");
  await ana
    .getByRole("dialog", { name: "Cómo se calcula STR" })
    .getByRole("button", { name: "Cerrar", exact: true })
    .click();
  const log = await openLog(ana);
  await expect(log.getByText("Susurro")).toHaveCount(0);
  await expect(ana.getByText("Susurro")).toHaveCount(0);

  expect(await anaLeaks()).toEqual([]);
  expect(await brunoLeaks()).toEqual([]);
  // Control: el detector funciona (el GM sí recibe la habilidad oculta)
  expect((await gmSeen()).length).toBeGreaterThan(0);

  // El GM deshace el uso y la ficha vuelve a como estaba
  await showTab(gm, "Habilidades");
  await abilitiesTab(gm).getByRole("button", { name: "Deshacer último uso" }).click();
  await expect(gm.getByRole("status").filter({ hasText: "Se deshizo el uso" })).toBeVisible();
  await ana.reload();
  await expect(ana.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await showTab(ana, "Estadísticas");
  await expect(attributes(ana).getByText("→ 17")).toHaveCount(0);

  for (const page of [ana, bruno, gm]) await page.context().close();
});
