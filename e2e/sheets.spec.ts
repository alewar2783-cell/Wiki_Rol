import { expect, type Page, test } from "@playwright/test";
import {
  arrangeSheet,
  closeDice,
  openBar,
  openContext,
  openDice,
  openLobosSettings,
  openNow,
  openSheet,
  openStats,
  playAs,
} from "./helpers";

// Fichas modulares: lo que hace una persona con su ficha, con los usuarios del seed. Ana juega a
// Lyra (dueña de la ficha), Bruno a Tork (compañero: solo módulos públicos), y el GM ve todo.
const PASSWORD = "wiki-local-1234"; // solo existe en la base local (supabase/seed.sql)

async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/panel");
}

/** La dirección de la ficha de Lyra, la que se abre desde la lista de Personajes. */
async function lyraSheet(page: Page): Promise<string> {
  await page.goto("/w/eldoria");
  await playAs(page, "Lyra · Los Lobos");
  await openSheet(page, "Lyra");
  await page.waitForURL("**/fichas/**");
  return new URL(page.url()).pathname;
}

/** Abre la ficha conectada y, si no se pide otra cosa, en Estadísticas (arranca en el Resumen). */
async function openLive(page: Page, href: string, stats = true) {
  await page.goto(href);
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await openNow(page);
  if (stats) await openStats(page);
}

/** Espera a que lleguen a la base los cambios en camino: cerrar la página antes los cancelaría. */
async function saved(page: Page) {
  await expect(page.locator("[data-sheet-saving=yes]")).toHaveCount(0);
}

/** Cambia un número como lo hace una persona. */
async function setNumber(page: Page, label: string, text: string) {
  const box = page.getByLabel(label, { exact: true });
  await box.fill(text);
  await box.blur();
  await saved(page);
}

test.describe.configure({ mode: "serial" });

test("Ana usa su ficha y el GM lo ve al instante", async ({ browser }) => {
  const ana = await (await browser.newContext()).newPage();
  await signIn(ana, "ana@wiki.local");
  const href = await lyraSheet(ana);
  await openLive(ana, href);

  const gm = await (await browser.newContext()).newPage();
  await signIn(gm, "gm@wiki.local");
  await openLive(gm, href);
  // Si una corrida anterior quedó a medias, la base puede venir con otro valor
  await setNumber(ana, "STR", "16");
  await expect(gm.getByLabel("STR", { exact: true })).toHaveValue("16");

  await setNumber(ana, "STR", "17");
  await expect(ana.getByLabel("Mod. STR", { exact: true })).toHaveValue("3");
  await expect(gm.getByLabel("STR", { exact: true })).toHaveValue("17");

  // Lo oculto no le llega, y la fórmula que lo usa se ve con candado
  await expect(ana.getByText("CANARIO-")).toHaveCount(0);
  await expect(gm.getByText(/^Corrupción/).first()).toBeVisible();
  await expect(
    ana
      .getByRole("region", { name: "Atributos" })
      .getByLabel("Depende de un valor que no puedes ver"),
  ).toBeVisible();

  await setNumber(ana, "STR", "16");
  await gm.context().close();
  await ana.context().close();
});

test("Ana corrige un valor calculado y quita la corrección", async ({ page }) => {
  await signIn(page, "ana@wiki.local");
  await openLive(page, await lyraSheet(page));
  await setNumber(page, "Mod. STR", "9");
  await expect(page.getByRole("button", { name: "Quitar corrección" })).toBeVisible();
  await expect(page.getByLabel("Mod. STR", { exact: true })).toHaveValue("9");
  await page.getByRole("button", { name: "Quitar corrección" }).click();
  await expect(page.getByLabel("Mod. STR", { exact: true })).toHaveValue("3");
  await saved(page);
});

test("Ana tira desde su ficha", async ({ page }) => {
  await signIn(page, "ana@wiki.local");
  await openLive(page, await lyraSheet(page));
  await page.getByRole("button", { name: "Tirar STR" }).first().click();
  await openDice(page);
  const log = page
    .getByRole("complementary", { name: "Dados", exact: true })
    .getByRole("region", { name: "Registro de la partida" });
  await expect(log.getByText("Tirar STR").first()).toBeVisible();
  await expect(log.getByText("1d20 + 3").first()).toBeVisible();
});

test("Bruno ve solo los módulos públicos de Lyra", async ({ browser }) => {
  const ana = await (await browser.newContext()).newPage();
  await signIn(ana, "ana@wiki.local");
  const href = await lyraSheet(ana);
  await openLive(ana, href);

  const bruno = await (await browser.newContext()).newPage();
  await signIn(bruno, "bruno@wiki.local");
  await openLive(bruno, href);

  await expect(bruno.getByRole("region", { name: "Recursos" }).getByText("Vida")).toBeVisible();
  await expect(bruno.getByRole("region", { name: "Atributos" })).toHaveCount(0);
  await expect(bruno.getByLabel("Sumar a Vida")).toHaveCount(0);
  await expect(bruno.getByText("9/10", { exact: true })).toBeVisible();

  // Le llega el cambio en vivo
  await openBar(ana, "Vida");
  await ana.getByRole("button", { name: "Restar a Vida", exact: true }).click();
  await expect(bruno.getByText("8/10", { exact: true })).toBeVisible();
  await ana.getByRole("button", { name: "Sumar a Vida", exact: true }).click();
  await expect(bruno.getByText("9/10", { exact: true })).toBeVisible();
  await saved(ana);
  await bruno.context().close();
  await ana.context().close();
});

test("Ver como es solo lectura", async ({ browser, page }) => {
  const ana = await (await browser.newContext()).newPage();
  await signIn(ana, "ana@wiki.local");
  const href = await lyraSheet(ana);
  await ana.context().close();

  await signIn(page, "gm@wiki.local");
  await page.goto("/w/eldoria");
  await openContext(page, "viewAs");
  const viewAs = page.getByLabel("Ver como");
  const lyra = await viewAs
    .locator("option", { hasText: "Lyra · Los Lobos" })
    .getAttribute("value");
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST"),
    viewAs.selectOption(lyra as string),
  ]);
  await expect(page.getByText("Estás viendo la wiki como")).toBeVisible();
  await page.goto(href);
  await openNow(page);
  await openStats(page);
  await expect(page.getByRole("region", { name: "Atributos" })).toBeVisible();
  await expect(page.getByLabel("Sumar a Vida")).toHaveCount(0);
  await expect(page.getByLabel("STR", { exact: true })).toHaveCount(0);
  await expect(page.getByText("CANARIO-")).toHaveCount(0);
});

test("las pestañas se recuerdan y se dividen en PC", async ({ page }) => {
  await signIn(page, "ana@wiki.local");
  await openLive(page, await lyraSheet(page));
  const access = page.getByRole("tablist", { name: "Subpáginas de la ficha" });
  await access.getByRole("tab", { name: "Notas" }).click();
  await access.getByRole("tab", { name: "Información" }).click();
  await expect(page.getByRole("tabpanel", { name: "Información" })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Estadísticas" })).toBeHidden();

  await page.reload();
  await expect(page.getByRole("tab", { name: "Notas" })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Información" })).toBeVisible();

  // Dos paneles a la vez en PC
  // (solo se ofrece dividir cuando la ventana es ancha)
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.getByLabel("Ver al lado…").selectOption({ label: "Notas" });
  await expect(page.getByRole("tabpanel", { name: "Información" })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Notas" })).toBeVisible();

  // En el celular se ve uno por vez, y no se ofrece dividir
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByRole("tabpanel", { name: "Información" })).toBeHidden();
  await expect(page.getByRole("tabpanel", { name: "Notas" })).toBeVisible();
  await page.getByRole("tab", { name: "Estadísticas" }).click();
  await expect(page.getByRole("tabpanel", { name: "Estadísticas" })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Notas" })).toBeHidden();
  await expect(page.getByLabel("Ver al lado…")).toBeHidden();
});

test("Ana escribe una nota y el GM la lee", async ({ browser }) => {
  const stamp = `Nota ${Date.now()}`;
  const ana = await (await browser.newContext()).newPage();
  await signIn(ana, "ana@wiki.local");
  const href = await lyraSheet(ana);
  await openLive(ana, href);
  await ana
    .getByRole("tablist", { name: "Subpáginas de la ficha" })
    .getByRole("tab", { name: "Notas" })
    .click();
  const notes = ana.getByRole("tabpanel", { name: "Notas" });
  await notes.locator("[contenteditable=true]").last().click();
  // (el editor se entera un instante después de que el cursor se movió: un Enter pegado partiría la
  // nota donde cayó el clic. Una persona no llega a apretar tan rápido; el test, sí)
  await expect
    .poll(async () => {
      await ana.keyboard.press("Control+End");
      return ana.locator("[contenteditable=true]:focus").evaluate((element) => {
        const { state } = (
          element as unknown as {
            editor: { state: { selection: { to: number }; doc: { content: { size: number } } } };
          }
        ).editor;
        return state.doc.content.size - 1 - state.selection.to;
      });
    })
    .toBe(0);
  await ana.keyboard.press("Enter");
  await expect(ana.locator("[contenteditable=true]:focus")).toHaveText("");
  await ana.keyboard.type(stamp);
  await expect(notes.getByText("Autoguardado", { exact: true })).toBeVisible({ timeout: 15_000 });

  const gm = await (await browser.newContext()).newPage();
  await signIn(gm, "gm@wiki.local");
  await openLive(gm, href);
  await gm
    .getByRole("tablist", { name: "Subpáginas de la ficha" })
    .getByRole("tab", { name: "Notas" })
    .click();
  await expect(gm.getByRole("tabpanel", { name: "Notas" }).getByText(stamp)).toBeVisible();
  await gm.context().close();
  await ana.context().close();
});

test("Ana sube su retrato y lo ve en el HUD", async ({ page }) => {
  await signIn(page, "ana@wiki.local");
  const href = await lyraSheet(page);
  await openLive(page, href);
  await page.getByLabel("Cambiar retrato").setInputFiles({
    name: "secreto-del-final.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEUlEQVR4nGM4Mc0IjhiI4wAAk7IZAVNpIBEAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  const portrait = page.getByRole("img", { name: "Retrato de Lyra" });
  await expect(portrait).toBeVisible({ timeout: 15_000 });
  await openLive(page, href);
  await expect(portrait).toBeVisible();
  await expect(portrait).not.toHaveJSProperty("naturalWidth", 0);
  // Nunca con el nombre original: podría ser un spoiler
  expect(await portrait.getAttribute("src")).not.toContain("secreto");
});

test("El GM agrega Agilidad al molde, revisa la vista previa y la aplica", async ({ page }) => {
  test.setTimeout(90_000);
  const stamp = Date.now();
  const agilidad = `Agilidad ${stamp}`;
  await signIn(page, "gm@wiki.local");
  await page.goto("/w/eldoria/ajustes?s=moldes");

  // El molde predeterminado es el de la ficha de Lyra. El nombre cambia en cada corrida.
  const row = page.getByRole("listitem").filter({ hasText: "Predeterminada" }).first();
  await row.getByRole("button", { name: /^Editar / }).click();
  await row.getByLabel("Nombre de la plantilla", { exact: true }).fill(`D&D ${stamp}`);
  const attributes = row.getByRole("region", { name: "Módulo Atributos" });
  await attributes.getByLabel("Campo nuevo en Atributos", { exact: true }).fill(agilidad);
  await attributes.getByRole("button", { name: "Agregar campo a Atributos" }).click();

  // Las claves ya guardadas no se cambian; las nuevas, sí
  await expect(attributes.getByLabel("Clave de STR")).toBeDisabled();
  await expect(attributes.getByLabel(`Clave de ${agilidad}`)).toBeEnabled();

  // Una clave repetida no se guarda, y dice dónde
  await attributes.getByLabel(`Clave de ${agilidad}`).fill("fuerza");
  await row.getByRole("button", { name: "Guardar plantilla" }).click();
  await expect(attributes.getByText("Hay dos campos con la clave fuerza.")).toBeVisible();
  await attributes.getByLabel(`Clave de ${agilidad}`).fill(`agilidad_${stamp}`);
  await row.getByRole("button", { name: "Guardar plantilla" }).click();
  await expect(row.getByText("Guardado. Las fichas no cambian")).toBeVisible();

  // El cartel pregunta dónde aplicarlo; de entrada, solo en lo nuevo. Escape lo cierra a él, no a Ajustes
  const ask = page.getByRole("dialog", { name: /¿Dónde lo aplico\?$/ });
  await expect(ask.getByRole("radio", { name: /^Solo en las tarjetas nuevas/ })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(ask).toHaveCount(0);
  await expect(row.getByText(/desactualizadas?$/)).toBeVisible();

  // «Aplicar» abierto sin recargar ya trae marcadas las desactualizadas
  await row.getByRole("button", { name: /^Aplicar .* a fichas$/ }).click();
  await expect(row.getByRole("checkbox", { name: /^Lyra · Los Lobos/ })).toBeChecked();
  await expect(row.getByRole("button", { name: "Ver qué cambia" })).toBeEnabled();

  // La lista avisa que quedó desactualizada
  await page.goto("/w/eldoria/fichas");
  const lyra = page
    .getByRole("region", { name: "Los Lobos" })
    .getByRole("row")
    .filter({ hasText: "Lyra" });
  await expect(lyra.getByText("Desactualizada")).toBeVisible();

  // Vista previa y aplicar
  await page.goto("/w/eldoria/ajustes?s=moldes");
  const again = page.getByRole("listitem").filter({ hasText: `D&D ${stamp}` });
  await again.getByRole("button", { name: /^Aplicar .* a fichas$/ }).click();
  const dialog = again.getByRole("group", { name: /^Aplicar / });
  await dialog.getByRole("button", { name: "Ver qué cambia" }).click();
  await expect(dialog.getByText(agilidad).first()).toBeVisible();
  await dialog.getByRole("button", { name: /^Aplicar a \d+ fichas?$/ }).click();
  await expect(dialog.getByText("Listo: la plantilla ya está aplicada.")).toBeVisible();

  // Ya no está desactualizada, Lyra conserva sus valores y tiene el campo nuevo
  await page.goto("/w/eldoria/fichas");
  await expect(lyra.getByText("Desactualizada")).toHaveCount(0);
  await lyra.getByRole("link", { name: "Lyra" }).click();
  await openStats(page);
  await expect(page.getByLabel("STR", { exact: true })).toHaveValue("16");
  await expect(page.getByLabel(agilidad, { exact: true })).toBeVisible();
});

test("Plantillas: buscar, filtrar, duplicar y borrar", async ({ page }) => {
  await signIn(page, "gm@wiki.local");
  await page.goto("/w/eldoria/ajustes?s=plantillas");
  await page.waitForLoadState("networkidle");
  const popup = page.getByRole("dialog", { name: /^Ajustes del mundo/ });
  const card = (name: string) => popup.getByRole("listitem", { name, exact: true });

  await card("Compañero").getByRole("button", { name: "Más opciones de Compañero" }).click();
  await card("Compañero").getByRole("button", { name: "Duplicar" }).click();
  const copy = card("Compañero (2)");
  await expect(copy).toContainText("Ficha · mini-ficha");

  await popup.getByRole("searchbox", { name: "Buscar plantilla" }).fill("companero (2");
  await expect(card("Compañero")).toHaveCount(0);
  await expect(copy).toBeVisible();
  await popup.getByRole("button", { name: "De página", exact: true }).click();
  await expect(copy).toBeHidden();
  await popup.getByRole("button", { name: "De ficha", exact: true }).click();

  // Una mini-ficha no admite «Aplicar»: se guarda sin cartel y lo dice
  await copy.getByRole("button", { name: /^Editar / }).click();
  await copy
    .getByRole("region", { name: "Módulo Identidad" })
    .getByLabel("Nombre del módulo", { exact: true })
    .fill("Quién es");
  await copy.getByRole("button", { name: "Guardar plantilla" }).click();
  await expect(copy.getByText("Guardado. Solo cambia en las mini-fichas nuevas")).toBeVisible();
  await expect(page.getByRole("dialog", { name: /¿Dónde lo aplico\?$/ })).toHaveCount(0);

  const asked = page.waitForEvent("dialog").then(async (confirm) => {
    const message = confirm.message();
    await confirm.accept();
    return message;
  });
  await copy.getByRole("button", { name: "Más opciones de Compañero (2)" }).click();
  await copy.getByRole("button", { name: "Borrar", exact: true }).click();
  expect(await asked).toContain("Ninguna ficha la usa");
  await expect(copy).toHaveCount(0);
});

test("agregar un recurso propio", async ({ page }) => {
  await signIn(page, "ana@wiki.local");
  await openLive(page, await lyraSheet(page));
  await arrangeSheet(page);
  const resources = page.getByRole("region", { name: "Recursos" });
  await resources.getByRole("button", { name: "Agregar dato a Recursos" }).click();
  await resources.getByPlaceholder("Nombre").fill("Poder Demoníaco");
  await resources.getByLabel("Tipo", { exact: true }).selectOption("resource");
  await resources.getByLabel("Cómo se ve").selectOption("pips");
  await resources.getByRole("button", { name: "Agregar", exact: true }).click();
  await setNumber(page, "Máximo de Poder Demoníaco", "5");
  await setNumber(page, "Poder Demoníaco", "5");
  await expect(page.getByRole("checkbox", { name: "Poder Demoníaco: casilla 5" })).toBeChecked();
  await page.getByRole("checkbox", { name: "Poder Demoníaco: casilla 5" }).click();
  await expect(page.getByLabel("Poder Demoníaco", { exact: true })).toHaveValue("4");

  // Lo propio también se puede quitar
  await page.getByLabel("Opciones de Poder Demoníaco").click();
  await page.getByRole("button", { name: "Quitar Poder Demoníaco" }).click();
  await expect(page.getByLabel("Poder Demoníaco", { exact: true })).toHaveCount(0);
});

test("escribir 3,5 lo guarda; escribir texto muestra error y vuelve al valor", async ({ page }) => {
  await signIn(page, "ana@wiki.local");
  const href = await lyraSheet(page);
  await openLive(page, href);
  await setNumber(page, "Armadura", "3,5");
  await expect(page.getByLabel("Armadura", { exact: true })).toHaveValue("3,5");
  await openLive(page, href);
  await expect(page.getByLabel("Armadura", { exact: true })).toHaveValue("3,5");

  await setNumber(page, "Armadura", "hola");
  await expect(page.getByRole("alert").filter({ hasText: "no es válido" })).toBeVisible();
  await expect(page.getByLabel("Armadura", { exact: true })).toHaveValue("3,5");
});

test("el máximo calculado de un recurso muestra candado o error, no un número viejo", async ({
  browser,
}) => {
  const ana = await (await browser.newContext()).newPage();
  await signIn(ana, "ana@wiki.local");
  const href = await lyraSheet(ana);
  const gm = await (await browser.newContext()).newPage();
  await signIn(gm, "gm@wiki.local");
  await openLive(gm, href);
  await openLive(ana, href);

  const resources = gm.getByRole("region", { name: "Recursos" });
  await arrangeSheet(gm);
  await resources.getByRole("button", { name: "Agregar dato a Recursos" }).click();
  await resources.getByLabel("Nombre", { exact: true }).filter({ visible: true }).fill("Aguante");
  await resources.getByLabel("Tipo").filter({ visible: true }).selectOption("resource");
  await resources.getByRole("button", { name: "Agregar", exact: true }).click();
  await setNumber(gm, "Máximo de Aguante", "7");

  const setFormula = async (formula: string) => {
    const tools = gm.locator("details", { has: gm.getByLabel("Opciones de Aguante") });
    if ((await tools.getAttribute("open")) === null)
      await gm.getByLabel("Opciones de Aguante").click();
    await tools.getByLabel("Fórmula del máximo").fill(formula);
    await tools.getByRole("button", { name: "Guardar", exact: true }).click();
  };

  // Depende de la Corrupción oculta: el GM ve 8, y Ana un candado y ninguna barra con el 7 viejo
  await setFormula("@corrupcion * 2");
  await expect(resources.getByRole("progressbar", { name: "Aguante" })).toHaveAttribute(
    "aria-valuemax",
    "8",
  );
  const anaResources = ana.getByRole("region", { name: "Recursos" });
  await expect(anaResources.getByLabel("Depende de un valor que no puedes ver")).toBeVisible();
  await expect(anaResources.getByRole("progressbar", { name: "Aguante" })).toHaveCount(0);

  // Una fórmula que no se puede calcular avisa a los dos
  await setFormula("@no_existe + 1");
  await expect(resources.getByRole("alert")).toBeVisible();
  await expect(resources.getByRole("progressbar", { name: "Aguante" })).toHaveCount(0);
  await expect(anaResources.getByRole("alert")).toBeVisible();

  await gm.getByRole("button", { name: "Quitar Aguante" }).click();
  await expect(gm.getByLabel("Aguante", { exact: true })).toHaveCount(0);
  await gm.context().close();
  await ana.context().close();
});

test("dos toques seguidos no pierden ninguno, aunque la ficha tarde en volver", async ({
  page,
}) => {
  await signIn(page, "ana@wiki.local");
  const href = await lyraSheet(page);
  await openLive(page, href);
  const life = page.getByRole("region", { name: "Recursos" }).getByRole("textbox", {
    name: "Vida",
    exact: true,
  });
  const before = Number(await life.inputValue());
  await openBar(page, "Vida");

  // La ficha actualizada tarda: guardar ya terminó, pero la nueva queda retenida hasta soltarla
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(
    (url) => url.pathname === href,
    async (route) => {
      if (route.request().method() === "GET" && route.request().headers()["rsc"]) await held;
      await route.continue().catch(() => {});
    },
  );
  const firstSave = page.waitForResponse((response) => response.request().method() === "POST");
  await page.getByRole("button", { name: "Restar a Vida", exact: true }).click();
  await firstSave;
  await expect(life).toHaveValue(String(before - 1));
  await page.getByRole("button", { name: "Restar a Vida", exact: true }).click();
  await expect(life).toHaveValue(String(before - 2));
  release();
  await saved(page);
  await page.unrouteAll({ behavior: "ignoreErrors" });

  await openLive(page, href);
  await expect(life).toHaveValue(String(before - 2));
  await life.fill(String(before));
  await life.blur();
  await saved(page);
});

test("DoD Base: del unirse a la partida al molde aplicado", async ({ browser }) => {
  test.setTimeout(240_000);
  const run = Date.now().toString(36);
  const character = `Kira ${run}`;

  const gm = await (await browser.newContext()).newPage();
  await signIn(gm, "gm@wiki.local");
  const settings = await openLobosSettings(gm);
  const create = settings.getByRole("button", {
    name: "Crear enlace de invitación para Los Lobos",
    exact: true,
  });
  if (await create.isVisible()) await create.click();
  // El enlace es una llave: no está a la vista hasta pedirlo
  const show = settings.getByRole("button", {
    name: "Mostrar el enlace de Los Lobos",
    exact: true,
  });
  await expect(show).toBeVisible();
  await expect(settings.getByText(/\/unirse\//)).toHaveCount(0);
  await show.click();
  const link = (await settings.getByText(/\/unirse\//).textContent()) as string;
  const code = link.split("/unirse/")[1] as string;

  // 1. Alguien nuevo se une y recibe su ficha, con los valores por defecto
  const player = await (await browser.newContext()).newPage();
  await player.goto(`/unirse/${code}`);
  await player.getByRole("link", { name: "Entrar o crear cuenta" }).click();
  await player.getByRole("button", { name: "¿No tienes cuenta? Crear una" }).click();
  await player.getByLabel("Tu nombre").fill(`Jugadora ${run}`);
  await player.getByLabel("Email").fill(`nueva-${run}@wiki.local`);
  await player.getByLabel("Contraseña").fill(PASSWORD);
  await player.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await player.waitForURL(`**/unirse/${code}`);
  await player.getByLabel("Nombre del personaje").fill(character);
  await player.getByRole("button", { name: "Unirme" }).click();
  await player.waitForURL("**/w/eldoria**");
  // (la ficha viva está en el apartado «Personajes»; «Ficha de …» de la lista Wiki es la página de texto)
  await openSheet(player, character);
  await player.waitForURL("**/fichas/**");
  const href = new URL(player.url()).pathname;
  await openLive(player, href, false);
  await expect(player.getByRole("heading", { name: character, level: 1 })).toBeVisible();
  // (la cabecera muestra la identidad en el Resumen; en las demás pestañas se achica)
  await expect(player.getByLabel("Nivel", { exact: true })).toHaveValue("1");
  await openStats(player);
  await expect(player.getByLabel("STR", { exact: true })).toHaveValue("10");
  await expect(player.getByLabel("Mod. STR", { exact: true })).toHaveValue("0");

  // 2. Cambia sus stats y el GM lo ve sin recargar
  await gm.goto("/w/eldoria/fichas");
  await gm.getByRole("link", { name: character, exact: true }).first().click();
  await expect(gm.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await openNow(gm);
  await openStats(gm);
  await setNumber(player, "STR", "14");
  await expect(gm.getByLabel("STR", { exact: true })).toHaveValue("14");

  // 3. Modificador y salvación se recalculan; la corrección se pone y se quita
  await expect(player.getByLabel("Mod. STR", { exact: true })).toHaveValue("2");
  await expect(player.getByLabel("Salv. STR", { exact: true })).toHaveValue("2");
  await setNumber(player, "Mod. STR", "5");
  await expect(player.getByLabel("Salv. STR", { exact: true })).toHaveValue("5");
  await player.getByRole("button", { name: "Quitar corrección" }).click();
  await expect(player.getByLabel("Mod. STR", { exact: true })).toHaveValue("2");
  await saved(player);

  // 4. Tira usando un stat, y queda en el registro
  await player.getByRole("button", { name: "Tirar STR" }).first().click();
  await openDice(player);
  const log = player
    .getByRole("complementary", { name: "Dados", exact: true })
    .getByRole("region", { name: "Registro de la partida" });
  await expect(log.getByText("Tirar STR").first()).toBeVisible();
  await expect(log.getByText("1d20 + 2").first()).toBeVisible();
  await closeDice(player);

  // 5. Lo oculto no le llega, y una fórmula que lo usa se ve con candado
  await arrangeSheet(gm);
  const attributes = gm.getByRole("region", { name: "Atributos" });
  const addToAttributes = async (label: string) => {
    await attributes.getByRole("button", { name: "Agregar dato a Atributos" }).click();
    await attributes.getByLabel("Nombre", { exact: true }).filter({ visible: true }).fill(label);
    await attributes.getByRole("button", { name: "Agregar", exact: true }).click();
    await expect(gm.getByLabel(label, { exact: true })).toBeVisible();
  };
  await addToAttributes("Maldad");
  await setNumber(gm, "Maldad", "4");
  await addToAttributes("Pureza");
  await gm.getByLabel("Opciones de Pureza").click();
  await gm.getByLabel("Fórmula", { exact: true }).filter({ visible: true }).fill("10 - @maldad");
  await gm.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(gm.getByLabel("Pureza", { exact: true })).toHaveValue("6");
  await gm.getByLabel("Opciones de Maldad").click();
  await gm.getByRole("button", { name: "Ocultar Maldad" }).click();
  await expect(gm.getByLabel("Oculto para el jugador")).toBeVisible();

  const playerAttributes = player.getByRole("region", { name: "Atributos" });
  await expect(playerAttributes.getByText("Pureza", { exact: true }).first()).toBeVisible();
  await expect(player.getByText("Maldad")).toHaveCount(0);
  await expect(playerAttributes.getByLabel("Depende de un valor que no puedes ver")).toBeVisible();

  // 6. Un módulo público llega a otro jugador de la partida; el resto, no
  const bruno = await (await browser.newContext()).newPage();
  await signIn(bruno, "bruno@wiki.local");
  await gm.getByRole("checkbox", { name: "Público: Recursos" }).click();
  await expect(gm.getByRole("checkbox", { name: "Público: Recursos" })).toBeChecked();
  await openLive(bruno, href);
  await expect(bruno.getByRole("region", { name: "Recursos" })).toBeVisible();
  await expect(bruno.getByRole("region", { name: "Atributos" })).toHaveCount(0);
  await expect(bruno.getByLabel("STR", { exact: true })).toHaveCount(0);
  await bruno.context().close();

  // 7. El GM agrega un campo al molde, mira la vista previa, lo aplica y no se pisa ningún valor
  const destino = `Destino ${run}`;
  await gm.goto("/w/eldoria/ajustes?s=moldes");
  const row = gm.getByRole("listitem").filter({ hasText: "Predeterminada" }).first();
  await row.getByRole("button", { name: /^Editar / }).click();
  const templateAttributes = row.getByRole("region", { name: "Módulo Atributos" });
  await templateAttributes.getByLabel("Campo nuevo en Atributos", { exact: true }).fill(destino);
  await templateAttributes.getByRole("button", { name: "Agregar campo a Atributos" }).click();
  await row.getByRole("button", { name: "Guardar plantilla" }).click();
  await expect(row.getByText("Guardado. Las fichas no cambian")).toBeVisible();
  const dialog = gm.getByRole("dialog", { name: /¿Dónde lo aplico\?$/ });
  await dialog.getByRole("radio", { name: /^También en las que ya existen/ }).check();
  await dialog.getByRole("button", { name: "Ver qué cambia" }).click();
  await expect(dialog.getByText(destino).first()).toBeVisible();
  await dialog.getByRole("button", { name: /^Aplicar a \d+ fichas?$/ }).click();
  await expect(dialog.getByText("Listo: la plantilla ya está aplicada.")).toBeVisible();
  await openLive(player, href);
  await expect(player.getByLabel(destino, { exact: true })).toBeVisible();
  await expect(player.getByLabel("STR", { exact: true })).toHaveValue("14");
  await expect(player.getByText("Maldad")).toHaveCount(0);

  // 8. Las pestañas se abren, se recuerdan y se dividen en PC; en el celular se ve una por vez
  const access = player.getByRole("tablist", { name: "Subpáginas de la ficha" });
  await access.getByRole("tab", { name: "Notas" }).click();
  await openLive(player, href, false);
  await expect(player.getByRole("tabpanel", { name: "Notas" })).toBeVisible();
  // (solo se ofrece dividir cuando la ventana es ancha)
  await player.setViewportSize({ width: 1920, height: 1080 });
  await player.getByLabel("Ver al lado…").selectOption({ label: "Estadísticas" });
  await expect(player.getByRole("tabpanel", { name: "Estadísticas" })).toBeVisible();
  await expect(player.getByRole("tabpanel", { name: "Notas" })).toBeVisible();
  await player.setViewportSize({ width: 375, height: 812 });
  await expect(player.getByRole("tabpanel", { name: "Notas" })).toBeHidden();
  await expect(player.getByRole("tabpanel", { name: "Estadísticas" })).toBeVisible();

  await gm.context().close();
  await player.context().close();
});
