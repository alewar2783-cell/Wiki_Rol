import { type Browser, expect, type Page, test } from "@playwright/test";
import {
  arrangeSheet,
  closeZone,
  editData,
  expectSlot,
  openContext,
  openZone,
  lobosSheetHref,
  openNow,
} from "./helpers";

// El Inventario de punta a punta, con los usuarios del seed: Ana juega a Lyra, Bruno a Tork y el GM
// administra. Cada corrida usa nombres propios y borra lo suyo; si una queda a medias, `pnpm db:reset`.
const PASSWORD = "wiki-local-1234"; // solo existe en la base local (supabase/seed.sql)
const run = Date.now().toString(36);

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

/** La tarjeta de la partida Los Lobos, en la portada del mundo. */
/** Abre la ficha en su pestaña Inventario. */
async function openInventory(page: Page, href: string) {
  await page.goto(href);
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await page.waitForLoadState("networkidle");
  await page
    .getByRole("tablist", { name: "Subpáginas de la ficha" })
    .getByRole("tab", { name: "Inventario", exact: true })
    .click();
  await expect(tab(page)).toBeVisible();
}

function tab(page: Page) {
  return page.getByRole("tabpanel", { name: "Inventario" });
}

async function saved(page: Page) {
  await expect(page.locator("[data-sheet-saving=no]")).toBeAttached();
}

async function addItem(page: Page, name: string) {
  await tab(page).getByRole("button", { name: "Nuevo", exact: true }).click();
  await tab(page).getByLabel("Nombre del objeto").fill(name);
  await tab(page).getByRole("button", { name: "Crear", exact: true }).click();
  await expect(itemLink(page, name)).toBeVisible();
}

function itemLink(page: Page, name: string) {
  return tab(page).getByRole("table").getByRole("link", { name, exact: true });
}

function equip(page: Page, name: string) {
  return tab(page).getByRole("checkbox", { name: `Equipar ${name}`, exact: true });
}

function quantity(page: Page, name: string) {
  return tab(page).getByRole("textbox", { name: `Cantidad de ${name}`, exact: true });
}

async function setQuantity(page: Page, name: string, value: string) {
  await quantity(page, name).fill(value);
  await quantity(page, name).blur();
  await saved(page);
}

async function openPanel(page: Page, name: string) {
  await itemLink(page, name).click();
  const panel = page.getByRole("article", { name, exact: true });
  await expect(panel).toBeVisible({ timeout: 15_000 });
  return panel;
}

async function closePanel(page: Page, name: string) {
  const panel = page.getByRole("article", { name, exact: true });
  await page.getByRole("link", { name: `Cerrar ${name}`, exact: true }).click();
  await expect(panel).toHaveCount(0);
}

/** Le asigna un espacio a un objeto desde su panel. */
async function setSlot(page: Page, name: string, slot: string) {
  const panel = await openPanel(page, name);
  await editData(panel);
  await panel.getByLabel("Espacio", { exact: true }).selectOption({ label: slot });
  await saved(page);
  await closePanel(page, name);
}

async function deleteItem(page: Page, name: string) {
  const panel = await openPanel(page, name);
  page.once("dialog", (dialog) => dialog.accept());
  await panel.getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(itemLink(page, name)).toHaveCount(0);
}

/**
 * Borra los escudos que dejó un intento anterior de este mismo test. Si el intento falló a la
 * mitad, sus escudos siguen equipados y llenan el límite de 1: el reintento (que usa otros
 * nombres) no podía equipar y fallaba siempre, aunque el fallo original fuera pasajero.
 */
async function deleteLeftoverShields(page: Page) {
  const left = tab(page)
    .getByRole("table")
    .getByRole("link", { name: /^Escudo (uno|dos) / });
  for (const name of await left.allInnerTexts()) await deleteItem(page, name);
}

/** Da al otro personaje desde el panel del objeto. */
async function give(page: Page, name: string, amount: string) {
  const panel = await openPanel(page, name);
  await panel.getByRole("button", { name: "Dar", exact: true }).click();
  const form = panel.getByRole("form", { name: `Dar ${name}` });
  await form.getByRole("combobox").selectOption({ label: "Tork" });
  await form.getByLabel("Cantidad", { exact: true }).fill(amount);
  await form.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(panel).toHaveCount(0, { timeout: 15_000 });
}

/** Una vuelta por un cambio del molde: el GM lo aplica a las fichas. */
async function applyDefaultTemplate(gm: Page, row: ReturnType<Page["getByRole"]>) {
  await row.getByRole("button", { name: /^Aplicar .* a fichas$/ }).click();
  const dialog = row.getByRole("group", { name: /^Aplicar / });
  await dialog.getByRole("button", { name: "Ver qué cambia" }).click();
  await dialog.getByRole("button", { name: /^Aplicar a \d+ fichas?$/ }).click();
  await expect(dialog.getByText("Listo: la plantilla ya está aplicada.")).toBeVisible();
}

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

let lyra = "";
let tork = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  const gm = await person(browser, "gm@wiki.local");
  lyra = await lobosSheetHref(gm, "Lyra");
  tork = await lobosSheetHref(gm, "Tork");
  await gm.context().close();
});

test("1. un jugador crea un objeto, le suma cantidad y el GM lo ve al instante", async ({
  browser,
}) => {
  const name = `Cuerda ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  const gm = await person(browser, "gm@wiki.local");
  await openInventory(ana, lyra);
  await openInventory(gm, lyra);

  await addItem(ana, name);
  await expect(itemLink(gm, name)).toBeVisible();
  await setQuantity(ana, name, "4");
  await expect(quantity(gm, name)).toHaveValue("4");

  await deleteItem(ana, name);
  await gm.context().close();
  await ana.context().close();
});

test("2. convierte 15 de cobre a plata y ve lo que sobra", async ({ page }) => {
  await signIn(page, "ana@wiki.local");
  await openInventory(page, lyra);
  const cobre = tab(page).getByLabel("Cobre", { exact: true });
  const plata = tab(page).getByLabel("Plata", { exact: true });
  await cobre.fill("15");
  await cobre.blur();
  await plata.fill("0");
  await plata.blur();
  await saved(page);

  await tab(page).getByRole("button", { name: "Convertir", exact: true }).click();
  const form = tab(page).getByRole("form", { name: "Convertir monedas" });
  await form.getByLabel("Cantidad").fill("15");
  await expect(form.getByRole("status")).toHaveText("Usas 10 de Cobre y recibes 1 de Plata.");
  await form.getByRole("button", { name: "Confirmar", exact: true }).click();

  await expect(cobre).toHaveValue("5");
  await expect(plata).toHaveValue("1");
});

test("3 y 4. el límite de un espacio bloquea, el GM lo sube y aplicar el molde no lo pisa", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const first = `Escudo uno ${run}`;
  const second = `Escudo dos ${run}`;
  // Una corrida anterior lo dejó en 2
  const gm = await person(browser, "gm@wiki.local");
  await openInventory(gm, lyra);
  const limit = (await openZone(gm, "Armas")).getByLabel("Límite de Escudo", { exact: true });
  await limit.fill("1");
  await limit.blur();
  await saved(gm);
  await closeZone(gm);

  const ana = await person(browser, "ana@wiki.local");
  await openInventory(ana, lyra);
  await deleteLeftoverShields(ana);
  await addItem(ana, first);
  await addItem(ana, second);
  await setSlot(ana, first, "Escudo");
  await setSlot(ana, second, "Escudo");

  // 3. Hasta el límite, y el siguiente queda bloqueado con un mensaje claro
  await equip(ana, first).click();
  await saved(ana);
  await expect(equip(ana, first)).toBeChecked();
  await equip(ana, second).click();
  await expect(
    tab(ana).getByRole("alert").filter({ hasText: "Escudo está lleno (1/1)." }),
  ).toBeVisible();
  await expect(equip(ana, second)).not.toBeChecked();

  // 4. El GM sube el límite solo en esta ficha, y el jugador equipa
  await openZone(gm, "Armas");
  await limit.fill("2");
  await limit.blur();
  await saved(gm);
  await closeZone(gm);
  await expectSlot(ana, "Armas", "esp_escudo", "1/2");
  await equip(ana, second).click();
  await saved(ana);
  await expect(equip(ana, second)).toBeChecked();
  await expectSlot(ana, "Armas", "esp_escudo", "2/2");

  // El molde cambia, con una moneda y un espacio nuevos, y se aplica: el límite de Lyra sigue en 2
  const gema = `Gema ${run}`;
  const anillo = `Anillo ${run}`;
  await gm.goto("/w/eldoria/ajustes?s=moldes");
  await gm.waitForLoadState("networkidle");
  const row = gm.getByRole("listitem").filter({ hasText: "Predeterminada" }).first();
  await row.getByRole("button", { name: /^Editar / }).click();

  const economy = row.getByRole("region", { name: "Módulo Economía" });
  await economy.getByLabel("Campo nuevo en Economía", { exact: true }).fill(gema);
  await economy.getByLabel("Tipo del campo nuevo en Economía").selectOption({ label: "Moneda" });
  await economy.getByRole("button", { name: "Agregar campo a Economía" }).click();
  const value = economy.getByLabel(`Valor de ${gema}`, { exact: true });
  await value.fill("500");
  await value.blur();
  await expect(economy.getByLabel(`Fórmula de ${gema}`)).toHaveCount(0);

  const gear = row.getByRole("region", { name: "Módulo Equipo" });
  await gear.getByLabel("Campo nuevo en Equipo", { exact: true }).fill(anillo);
  await gear.getByLabel("Tipo del campo nuevo en Equipo").selectOption({ label: "Espacio" });
  await gear.getByRole("button", { name: "Agregar campo a Equipo" }).click();
  const capacity = gear.getByLabel(`Cantidad: ${anillo}`, { exact: true });
  await capacity.fill("2");
  await capacity.blur();

  // La tabla de objetos no lleva campos, y ya existe: no se ofrece otra
  const objects = row.getByRole("region", { name: "Módulo Objetos" });
  await expect(objects.getByRole("button", { name: "Agregar campo a Objetos" })).toHaveCount(0);
  await expect(row.getByRole("button", { name: "Agregar tabla de objetos" })).toHaveCount(0);

  // Listas de objetos: una opción por línea, sin perder las que ya había
  const lists = row.getByRole("region", { name: "Listas de objetos" });
  const types = lists.getByLabel("Tipos", { exact: true });
  const kind = `Reliquia ${run}`;
  await types.fill(`${await types.inputValue()}\n${kind}`);
  await types.blur();

  await row.getByRole("button", { name: "Guardar plantilla" }).click();
  await expect(row.getByText("Guardado. Las fichas no cambian")).toBeVisible();
  await gm.goto("/w/eldoria/ajustes?s=moldes");
  await gm.waitForLoadState("networkidle");
  await applyDefaultTemplate(
    gm,
    gm.getByRole("listitem").filter({ hasText: "Predeterminada" }).first(),
  );

  await openInventory(ana, lyra);
  await expectSlot(ana, "Armas", "esp_escudo", "2/2");
  await expect(tab(ana).getByLabel(gema, { exact: true })).toBeVisible();
  await expect((await openZone(ana, "Brazos")).getByText(anillo, { exact: true })).toBeVisible();
  await closeZone(ana);
  const panel = await openPanel(ana, first);
  await editData(panel);
  await expect(panel.getByRole("checkbox", { name: kind, exact: true })).toBeVisible();
  await closePanel(ana, first);

  await deleteItem(ana, first);
  await deleteItem(ana, second);
  await gm.context().close();
  await ana.context().close();
});

test("5 y 10. sin espacio se equipa sin límite, y se ve en el HUD; borrar y restaurar", async ({
  page,
}) => {
  const name = `Amuleto ${run}`;
  await signIn(page, "ana@wiki.local");
  await openInventory(page, lyra);
  await addItem(page, name);
  await equip(page, name).click();
  await saved(page);

  // 5. Sin espacio
  // (va a su zona del equipamiento: un amuleto cae en «Reliquias», en la parte «Sin espacio» de la ventana)
  const zone = await openZone(page, "Reliquias");
  const loose = zone.getByRole("region", { name: "Sin espacio" });
  await expect(loose.getByRole("link", { name, exact: true })).toBeVisible();
  await closeZone(page);

  // 10. Lo equipado se ve fuera del inventario: el acceso «Equipamiento» de la columna y «Para pelear rápido» del Resumen
  const sheetTab = (tabName: string) =>
    page
      .getByRole("tablist", { name: "Subpáginas de la ficha" })
      .getByRole("tab", { name: tabName, exact: true });
  const gear = page.getByRole("tabpanel", { name: "Resumen" });
  // (en una pantalla angosta la columna va plegada en «Ahora en juego»)
  await openNow(page);
  await expect(page.getByRole("button", { name: /^Equipamiento \d+ puestos?$/ })).toBeVisible();
  await sheetTab("Resumen").click();
  // (la sección puede venir plegada, y muestra cuatro renglones hasta pedir el resto)
  const quick = gear.getByRole("region", { name: "Para pelear rápido" });
  const fold = quick.getByRole("button", { name: /^Para pelear rápido/ });
  if ((await fold.getAttribute("aria-expanded")) === "false") await fold.click();
  const all = quick.getByRole("button", { name: /^Ver los \d+$/ });
  if (await all.isVisible()) await all.click();
  await expect(quick.getByRole("link", { name, exact: true })).toBeVisible();
  await sheetTab("Inventario").click();

  // Borrado: sale de la tabla y del Resumen, y al restaurar vuelve desequipado
  await deleteItem(page, name);
  await sheetTab("Resumen").click();
  await expect(gear).toBeVisible();
  await expect(gear.getByRole("link", { name, exact: true })).toHaveCount(0);
  await sheetTab("Inventario").click();
  await tab(page).getByText("Objetos borrados").click();
  await tab(page)
    .getByRole("button", { name: `Restaurar ${name}` })
    .click();
  await expect(itemLink(page, name)).toBeVisible();
  await expect(equip(page, name)).not.toBeChecked();
  await deleteItem(page, name);
});

test("6. el panel escribe en la página del objeto, que no sale en el árbol ni en la búsqueda; y /p/<id> no la abre", async ({
  page,
}) => {
  const name = `Grimorio ${run}`;
  const text = `Conjuro ${run}`;
  await signIn(page, "ana@wiki.local");
  await openInventory(page, lyra);
  await addItem(page, name);
  const panel = await openPanel(page, name);
  await panel.getByRole("button", { name: "Escribe acá…" }).click();
  const editor = panel.locator("[contenteditable=true]").last();
  await expect(editor).toBeVisible({ timeout: 15_000 });
  await editor.click();
  await page.keyboard.type(text);
  await expect(panel.getByText("Autoguardado", { exact: true })).toBeVisible({ timeout: 15_000 });

  const pageId = await panel.locator("[data-item-page]").getAttribute("data-item-page");
  expect(pageId).toBeTruthy();

  await page.reload();
  await expect(page.getByRole("article", { name, exact: true }).getByText(text)).toBeVisible({
    timeout: 15_000,
  });

  // Fuera del árbol y de la búsqueda
  await page.goto("/w/eldoria");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("link", { name, exact: true })).toHaveCount(0);
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Buscar en el mundo" });
  for (const query of [name, text]) {
    await search.fill(query);
    await expect(page.getByText("No hay nada con ese texto que puedas ver.")).toBeVisible({
      timeout: 15_000,
    });
  }

  // Tampoco se abre como una página suelta
  await page.goto(`/w/eldoria/p/${pageId}`);
  await expect(page.getByText("Página no encontrada")).toBeVisible();
  await expect(page.getByText(text)).toHaveCount(0);

  await openInventory(page, lyra);
  await deleteItem(page, name);
});

test("7. el GM crea uno oculto y uno visible: el jugador toma el visible, y su copia no cambia", async ({
  browser,
}) => {
  const hidden = `Espada ${run}`;
  const visible = `Poción ${run}`;
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria/catalogo");
  await gm.waitForLoadState("networkidle");
  for (const name of [hidden, visible]) {
    await gm.getByRole("button", { name: "Nuevo", exact: true }).click();
    await gm.getByLabel("Nombre del objeto").fill(name);
    await gm.getByRole("button", { name: "Crear", exact: true }).click();
    await expect(gm.getByRole("link", { name, exact: true })).toBeVisible();
  }
  const toggle = gm.getByRole("checkbox", { name: `Visible para jugadores: ${visible}` });
  await toggle.click();
  await expect(toggle).toBeChecked();

  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria/catalogo");
  await ana.waitForLoadState("networkidle");
  await expect(ana.getByText(visible, { exact: true })).toBeVisible();
  await expect(ana.getByText(hidden, { exact: true })).toHaveCount(0);
  await ana.getByLabel(`Cuántos de ${visible}`).fill("2");
  await ana.getByRole("button", { name: `Tomar ${visible}` }).click();
  await expect(ana.getByRole("status").filter({ hasText: "Listo" })).toBeVisible();

  // También desde la pestaña, con Del catálogo
  await openInventory(ana, lyra);
  await expect(quantity(ana, visible)).toHaveValue("2");
  await tab(ana).getByRole("button", { name: "Del catálogo", exact: true }).click();
  const dialog = ana.getByRole("dialog", { name: "Del catálogo" });
  await expect(dialog.getByText(hidden, { exact: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: `Tomar ${visible}` }).click();
  await expect(dialog).toHaveCount(0);
  await expect(quantity(ana, visible).first()).toBeVisible();

  // Cambiar y borrar lo del catálogo no toca las copias
  await gm.getByRole("link", { name: visible, exact: true }).click();
  const panel = gm.getByRole("article", { name: visible, exact: true });
  const renamed = `Elixir ${run}`;
  await panel.getByLabel("Nombre", { exact: true }).fill(renamed);
  await panel.getByLabel("Nombre", { exact: true }).blur();
  // (abierto ocupa el lugar de la lista: el nombre nuevo se ve en su título)
  await expect(gm.getByRole("article", { name: renamed, exact: true })).toBeVisible();
  gm.once("dialog", (confirm) => confirm.accept());
  await gm
    .getByRole("article", { name: renamed, exact: true })
    .getByRole("button", { name: "Borrar", exact: true })
    .click();
  await expect(gm.getByRole("link", { name: renamed, exact: true })).toHaveCount(0);
  await openInventory(ana, lyra);
  await expect(quantity(ana, visible).first()).toBeVisible();

  await gm.context().close();
  await ana.context().close();
});

test("8. un jugador da 3 de 7: el otro acepta, y también se puede rechazar y cancelar", async ({
  browser,
}) => {
  const name = `Antídoto ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  const bruno = await person(browser, "bruno@wiki.local");
  await openInventory(ana, lyra);
  await addItem(ana, name);
  await setQuantity(ana, name, "7");

  // Aceptar: cada uno queda con lo suyo
  await give(ana, name, "3");
  await expect(tab(ana).getByText(`Esperando a Tork: 3 × ${name}`)).toBeVisible();
  await expect(quantity(ana, name)).toHaveValue("4");
  await openInventory(bruno, tork);
  await expect(tab(bruno).getByText(`Lyra te da 3 × ${name}`)).toBeVisible();
  await tab(bruno)
    .getByRole("button", { name: `Aceptar: ${name}` })
    .click();
  await expect(quantity(bruno, name)).toHaveValue("3");
  await expect(tab(bruno).getByText(`Lyra te da 3 × ${name}`)).toHaveCount(0);

  // Rechazar: vuelve a quien lo dio
  await openInventory(ana, lyra);
  await expect(tab(ana).getByText(`Esperando a Tork`)).toHaveCount(0);
  await give(ana, name, "1");
  await expect(quantity(ana, name)).toHaveValue("3");
  await openInventory(bruno, tork);
  await tab(bruno)
    .getByRole("button", { name: `Rechazar: ${name}` })
    .click();
  await expect(tab(bruno).getByText(`Lyra te da 1 × ${name}`)).toHaveCount(0);
  await expect(quantity(bruno, name)).toHaveValue("3");
  await openInventory(ana, lyra);
  await expect(quantity(ana, name)).toHaveValue("4");

  // Cancelar: y si el otro todavía miraba la entrega, se le avisa que ya no está
  await give(ana, name, "2");
  await openInventory(bruno, tork);
  await tab(ana)
    .getByRole("button", { name: `Cancelar: ${name}` })
    .click();
  await expect(quantity(ana, name)).toHaveValue("4");
  const late = tab(bruno).getByRole("button", { name: `Aceptar: ${name}` });
  if (await late.isVisible()) {
    await late.click();
    await expect(tab(bruno).getByRole("alert")).toHaveText("Esa entrega ya no está disponible.");
  }
  await expect(tab(bruno).getByText(`Lyra te da 2 × ${name}`)).toHaveCount(0);
  await expect(quantity(bruno, name)).toHaveValue("3");

  await deleteItem(ana, name);
  await deleteItem(bruno, name);
  await bruno.context().close();
  await ana.context().close();
});

test("9. un compañero ve la lista solo si el módulo es público, y nunca la página", async ({
  browser,
}) => {
  const name = `Secreto ${run}`;
  const text = `Nota privada ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  await openInventory(ana, lyra);
  await addItem(ana, name);
  await equip(ana, name).click();
  await saved(ana);
  const anaPanel = await openPanel(ana, name);
  await anaPanel.getByRole("button", { name: "Escribe acá…" }).click();
  const editor = anaPanel.locator("[contenteditable=true]").last();
  await expect(editor).toBeVisible({ timeout: 15_000 });
  await editor.click();
  await ana.keyboard.type(text);
  await expect(anaPanel.getByText("Autoguardado", { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await closePanel(ana, name);

  // Mientras no sea público, nada: ni la tabla ni el HUD
  const bruno = await person(browser, "bruno@wiki.local");
  await bruno.goto(lyra);
  await expect(bruno.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await bruno.waitForLoadState("networkidle");
  await expect(bruno.getByText(name, { exact: true })).toHaveCount(0);
  // (lo equipado hoy se muestra en el acceso «Equipamiento» y en las regiones del equipamiento: ninguno aparece)
  await expect(bruno.getByRole("button", { name: /^Equipamiento \d+ puestos?$/ })).toHaveCount(0);
  await expect(bruno.getByRole("region", { name: /^Equipado( y efectos)?$/ })).toHaveCount(0);

  const gm = await person(browser, "gm@wiki.local");
  await openInventory(gm, lyra);
  await arrangeSheet(gm);
  const open = gm.getByRole("checkbox", { name: "Público: Objetos" });
  await open.click();
  await expect(open).toBeChecked();
  await saved(gm);

  // Público: ve los datos y lo equipado; el panel no trae la página
  await openInventory(bruno, lyra);
  await expect(itemLink(bruno, name)).toBeVisible();
  await expect(bruno.getByRole("textbox", { name: `Cantidad de ${name}` })).toHaveCount(0);
  await openNow(bruno);
  await expect(bruno.getByRole("button", { name: /^Equipamiento \d+ puestos?$/ })).toBeVisible();
  await expect(
    bruno
      .getByRole("region", { name: "Para pelear rápido", exact: true })
      .first()
      .getByRole("link", { name, exact: true }),
  ).toBeVisible();
  const panel = await openPanel(bruno, name);
  await expect(panel.locator("[contenteditable=true]")).toHaveCount(0);
  await expect(panel.locator("[data-item-page]")).toHaveCount(0);
  await expect(bruno.getByText(text)).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Dar", exact: true })).toHaveCount(0);

  await open.click();
  await expect(open).not.toBeChecked();
  await saved(gm);
  await deleteItem(ana, name);
  await gm.context().close();
  await bruno.context().close();
  await ana.context().close();
});

test("doble toque en equipar con un solo lugar libre deja uno equipado", async ({ page }) => {
  const first = `Armadura uno ${run}`;
  const second = `Armadura dos ${run}`;
  await signIn(page, "ana@wiki.local");
  await openInventory(page, lyra);
  await addItem(page, first);
  await addItem(page, second);
  await setSlot(page, first, "Armadura");
  await setSlot(page, second, "Armadura");

  // Dos toques en el mismo instante, en los dos objetos: la base deja pasar uno solo. (Dos click() de
  // Playwright en paralelo mezclan sus movimientos de mouse, y alguno se pierde.)
  await tab(page).evaluate(
    (root, labels) => {
      for (const label of labels) {
        root.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)?.click();
      }
    },
    [`Equipar ${first}`, `Equipar ${second}`],
  );
  await saved(page);
  await expect(
    tab(page).getByRole("alert").filter({ hasText: "Armadura está lleno" }),
  ).toBeVisible();

  await openInventory(page, lyra);
  const on = [await equip(page, first).isChecked(), await equip(page, second).isChecked()];
  expect(on.filter(Boolean)).toHaveLength(1);
  await expectSlot(page, "Cuerpo", "esp_armadura", "1/1");

  await deleteItem(page, first);
  await deleteItem(page, second);
});

test("escribir en la cantidad no se pisa con un aviso en tiempo real del GM", async ({
  browser,
}) => {
  const name = `Flechas ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  const gm = await person(browser, "gm@wiki.local");
  await openInventory(ana, lyra);
  await openInventory(gm, lyra);
  await addItem(ana, name);
  await expect(itemLink(gm, name)).toBeVisible();

  // Ana está escribiendo cuando llega el cambio del GM: lo recibe, y no le borra lo que escribía
  await quantity(ana, name).fill("12");
  const uses = tab(gm).getByRole("textbox", { name: `Usos de ${name}`, exact: true });
  await uses.fill("5");
  await uses.blur();
  await saved(gm);
  await expect(tab(ana).getByRole("textbox", { name: `Usos de ${name}`, exact: true })).toHaveValue(
    "5",
  );
  await expect(quantity(ana, name)).toBeFocused();
  await expect(quantity(ana, name)).toHaveValue("12");

  await quantity(ana, name).blur();
  await saved(ana);
  await expect(quantity(gm, name)).toHaveValue("12");
  await deleteItem(ana, name);
  await gm.context().close();
  await ana.context().close();
});

test("en móvil: el objeto se abre en su pestaña, y sumar cantidad en la fila", async ({ page }) => {
  const name = `Vendas ${run}`;
  await signIn(page, "ana@wiki.local");
  await openInventory(page, lyra);
  await addItem(page, name);
  await setQuantity(page, name, "2");

  await page.setViewportSize({ width: 375, height: 812 });
  const row = tab(page).getByRole("listitem").filter({ hasText: name });
  await row.getByRole("button", { name: `Sumar a ${name}` }).click();
  await saved(page);
  await expect(quantity(page, name)).toHaveValue("3");

  await row.getByRole("link", { name, exact: true }).click();
  const panel = page.getByRole("article", { name, exact: true });
  await expect(panel).toBeVisible({ timeout: 15_000 });
  // Ocupa el ancho de la pestaña, sin salirse de la pantalla
  await expect(page.getByRole("tab", { name, exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const box = await panel.boundingBox();
  expect(box && box.width).toBeGreaterThan(300);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);

  page.once("dialog", (dialog) => dialog.accept());
  await panel.getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(panel).toHaveCount(0, { timeout: 15_000 });
});

test("Ver como no deja tocar el inventario, y el catálogo filtra lo oculto", async ({
  browser,
}) => {
  const name = `Linterna ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  await openInventory(ana, lyra);
  await addItem(ana, name);

  const gm = await person(browser, "gm@wiki.local");
  const hidden = `Daga ${run}`;
  await gm.goto("/w/eldoria/catalogo");
  await gm.waitForLoadState("networkidle");
  await gm.getByRole("button", { name: "Nuevo", exact: true }).click();
  await gm.getByLabel("Nombre del objeto").fill(hidden);
  await gm.getByRole("button", { name: "Crear", exact: true }).click();
  await expect(gm.getByRole("link", { name: hidden, exact: true })).toBeVisible();

  await gm.goto("/w/eldoria");
  await openContext(gm, "viewAs");
  const viewAs = gm.getByLabel("Ver como");
  const lyraOption = await viewAs
    .locator("option", { hasText: "Lyra · Los Lobos" })
    .getAttribute("value");
  await Promise.all([
    gm.waitForResponse((response) => response.request().method() === "POST"),
    viewAs.selectOption(lyraOption as string),
  ]);
  await expect(gm.getByText("Estás viendo la wiki como")).toBeVisible();

  await openInventory(gm, lyra);
  await expect(itemLink(gm, name)).toBeVisible();
  await expect(equip(gm, name)).toBeDisabled();
  await expect(gm.getByRole("textbox", { name: `Cantidad de ${name}` })).toHaveCount(0);
  await expect(tab(gm).getByRole("button", { name: "Nuevo", exact: true })).toHaveCount(0);

  await gm.goto("/w/eldoria/catalogo");
  await expect(gm.getByText(hidden, { exact: true })).toHaveCount(0);
  await expect(gm.getByRole("button", { name: "Nuevo", exact: true })).toHaveCount(0);

  await deleteItem(ana, name);
  await gm.context().close();
  await ana.context().close();
});

test("escribir un negativo no borra lo que hay: avisa y no guarda", async ({ page }) => {
  const name = `Oro falso ${run}`;
  await signIn(page, "ana@wiki.local");
  await openInventory(page, lyra);
  const oro = tab(page).getByLabel("Oro", { exact: true });
  await oro.fill("1200");
  await oro.blur();
  await saved(page);

  await oro.fill("-50");
  await oro.blur();
  await expect(tab(page).getByRole("alert").filter({ hasText: "no es válido" })).toBeVisible();
  await expect(oro).toHaveValue("1200");
  await openInventory(page, lyra);
  await expect(oro).toHaveValue("1200");

  await addItem(page, name);
  await setQuantity(page, name, "7");
  await quantity(page, name).fill("-3");
  await quantity(page, name).blur();
  await expect(tab(page).getByRole("alert").filter({ hasText: "no es válido" })).toBeVisible();
  await expect(quantity(page, name)).toHaveValue("7");
  await deleteItem(page, name);
});

test("tocar una casilla sin escribir no deshace lo que cambió otro", async ({ browser }) => {
  const name = `Clavos ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  const gm = await person(browser, "gm@wiki.local");
  await openInventory(ana, lyra);
  await openInventory(gm, lyra);
  await addItem(ana, name);
  await setQuantity(ana, name, "7");
  await expect(quantity(gm, name)).toHaveValue("7");

  // El GM deja el cursor en la cantidad, y mientras tanto Ana usa uno
  await quantity(gm, name).focus();
  await setQuantity(ana, name, "6");
  const uses = (page: Page) =>
    tab(page).getByRole("textbox", { name: `Usos de ${name}`, exact: true });
  await uses(ana).fill("2");
  await uses(ana).blur();
  await saved(ana);
  await expect(uses(gm)).toHaveValue("2");
  await quantity(gm, name).blur();
  await saved(gm);
  await expect(quantity(gm, name)).toHaveValue("6");

  await openInventory(ana, lyra);
  await expect(quantity(ana, name)).toHaveValue("6");
  await deleteItem(ana, name);
  await gm.context().close();
  await ana.context().close();
});

test("un compañero ve las monedas públicas aunque los objetos sean privados", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  await openInventory(gm, lyra);
  await arrangeSheet(gm);
  const economy = gm.getByRole("checkbox", { name: "Público: Economía" });
  await economy.click();
  await expect(economy).toBeChecked();
  await saved(gm);

  const bruno = await person(browser, "bruno@wiki.local");
  await openInventory(bruno, lyra);
  await expect(tab(bruno).getByText("Cobre", { exact: true })).toBeVisible();
  await expect(tab(bruno).getByRole("button", { name: "Convertir" })).toHaveCount(0);
  await expect(tab(bruno).getByRole("region", { name: "Objetos" })).toHaveCount(0);

  await economy.click();
  await expect(economy).not.toBeChecked();
  await saved(gm);
  await bruno.context().close();
  await gm.context().close();
});

test("mover una moneda en el molde no le cambia el valor a otra", async ({ page }) => {
  await signIn(page, "gm@wiki.local");
  await page.goto("/w/eldoria/ajustes?s=moldes");
  await page.waitForLoadState("networkidle");
  const row = page.getByRole("listitem").filter({ hasText: "Predeterminada" }).first();
  await row.getByRole("button", { name: /^Editar / }).click();
  const economy = row.getByRole("region", { name: "Módulo Economía" });
  await expect(economy.getByLabel("Valor de Cobre", { exact: true })).toHaveValue("1");
  await expect(economy.getByLabel("Valor de Plata", { exact: true })).toHaveValue("10");
  await economy
    .getByLabel("Tipo de Plata")
    .locator("xpath=..")
    .dragTo(economy.getByLabel("Tipo de Cobre").locator("xpath=.."), {
      sourcePosition: { x: 4, y: 12 },
      targetPosition: { x: 4, y: 4 },
    });
  await expect(economy.getByLabel(/^Valor de /).first()).toHaveAttribute(
    "aria-label",
    "Valor de Plata",
  );
  await expect(economy.getByLabel("Valor de Plata", { exact: true })).toHaveValue("10");
  await expect(economy.getByLabel("Valor de Cobre", { exact: true })).toHaveValue("1");

  // Un valor inválido no se convierte en otro: se marca, y no se guarda
  const plata = economy.getByLabel("Valor de Plata", { exact: true });
  await plata.fill("0");
  await plata.blur();
  await expect(plata).toHaveValue("0");
  await row.getByRole("button", { name: "Guardar plantilla" }).click();
  await expect(economy.getByRole("alert")).toBeVisible();
  await expect(row.getByText("Guardado. Las fichas no cambian")).toHaveCount(0);
});
