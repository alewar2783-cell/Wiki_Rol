import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  createPageFromList,
  openGmTools,
  openSection,
  person,
  playAsLyra,
  playLosLobos,
  revealToCurrent,
  shown,
  watchLeaks,
} from "./helpers";

// Las mazmorras (etapa 1) de punta a punta, con los usuarios del seed: el GM dibuja salas arrastrando sobre el plano,
// pone puertas y pines, agrega pisos, genera un piso con semilla y las incrusta en una página; Ana (jugadora) ve la Cripta recortada a lo revelado.
// Cada prueba crea su mazmorra con un nombre único y la borra al terminar (el CI empieza de una base limpia; en la
// local no se acumulan). Los selectores buscan la mazmorra por su nombre, así que sobreviven a lo que haya dejado
// otra corrida o el seed («Cripta de prueba» y la del canario).
const GM = "gm@wiki.local";
const CANARY_DUNGEON = "/w/eldoria/mazmorras/e1d00000-0000-4000-8000-000000000d90";
const SEED_DUNGEON = "/w/eldoria/mazmorras/e1d00000-0000-4000-8000-000000000d80";

// La mazmorra nueva trae un piso de 20 × 15 casillas
const COLS = 20;

const rooms = (page: Page) => page.locator("[data-room-id]");
const editToggle = (page: Page) => page.locator("[data-edit-toggle]");
const useTool = (page: Page, tool: string) => page.locator(`[data-tool="${tool}"]`).click();
const sheet = (page: Page) => page.getByRole("article", { name: "Ficha de la sala" });

/** El GM crea una mazmorra desde la lista y se queda en su pantalla. Devuelve su dirección. */
async function createDungeon(gm: Page, name: string): Promise<string> {
  await gm.goto("/w/eldoria/mazmorras");
  // (con la página ya lista: escribir antes de hidratar se pierde)
  await gm.waitForLoadState("networkidle");
  await gm.getByRole("button", { name: "Nueva mazmorra", exact: true }).click();
  const form = gm.getByRole("form", { name: "Nueva mazmorra" });
  await form.getByLabel("Nombre", { exact: true }).fill(name);
  await expect(form.getByLabel("Nombre", { exact: true })).toHaveValue(name);
  await form.getByRole("button", { name: "Crear mazmorra" }).click();
  await gm.waitForURL(/\/mazmorras\/[0-9a-f-]{36}$/);
  await expect(gm.getByRole("heading", { name, level: 1 })).toBeVisible();
  return gm.url();
}

/** Activa el modo edición (solo desde `md`) y espera a que aparezca la barra de herramientas. */
async function startEditing(gm: Page) {
  if (!(await editToggle(gm).textContent())?.includes("Listo")) await editToggle(gm).click();
  await expect(gm.locator('[data-tool="room"]')).toBeVisible();
}

async function stopEditing(gm: Page) {
  if ((await editToggle(gm).textContent())?.includes("Listo")) await editToggle(gm).click();
  await expect(gm.locator('[data-tool="room"]')).toHaveCount(0);
}

/** El punto de una casilla del plano en la pantalla (`fx`, `fy` = dónde dentro de la casilla: 0.5 es el centro). */
async function planPoint(page: Page, col: number, row: number, fx = 0.5, fy = 0.5) {
  const svg = page.locator("[data-dungeon-canvas] > svg");
  await svg.scrollIntoViewIfNeeded();
  const box = (await svg.boundingBox())!;
  const cell = box.width / COLS; // el zoom (por defecto 28 px por casilla) sale del propio plano
  return { x: box.x + (col + fx) * cell, y: box.y + (row + fy) * cell };
}

/** Un arrastre del puntero de una casilla a otra (el plano escucha pointerdown/move/up, no «drag»). */
async function dragOnPlan(page: Page, from: [number, number], to: [number, number]) {
  const a = await planPoint(page, ...from);
  const b = await planPoint(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
}

/** Un toque en una casilla del plano. */
async function tapPlan(page: Page, col: number, row: number, fx = 0.5, fy = 0.5) {
  const point = await planPoint(page, col, row, fx, fy);
  await page.mouse.click(point.x, point.y);
}

/** Con la herramienta Sala dibuja una sala de la casilla `from` a la `to` y espera a que aparezca. */
async function drawRoom(page: Page, from: [number, number], to: [number, number]) {
  const before = await rooms(page).count();
  await dragOnPlan(page, from, to);
  await expect(rooms(page)).toHaveCount(before + 1);
}

/** Borra la mazmorra que tiene abierta (Ajustes → escribir su nombre) y vuelve a la lista. */
async function removeDungeon(gm: Page, name: string) {
  await startEditing(gm);
  await gm.locator("summary", { hasText: "Ajustes de la mazmorra" }).click();
  await gm.getByLabel("Nombre de la mazmorra para confirmar").fill(name);
  await gm.locator('[data-dungeon-action="delete"]').click();
  await gm.waitForURL(/\/mazmorras$/);
  await gm.reload();
  await expect(gm.getByRole("link", { name: new RegExp(name) })).toHaveCount(0);
}

/** Los ids de las salas dibujadas ahora, en orden. */
const roomIds = (page: Page) =>
  rooms(page).evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-room-id") ?? ""));

const roomX = async (room: Locator) => Number(await room.getAttribute("x"));

// --- Pruebas ------------------------------------------------------------------------------------------------

test("Mazmorras: el GM dibuja dos salas, pone una puerta y un pin de enemigo enlazado a una página", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const name = `Cripta e2e ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  await createDungeon(gm, name);

  // Dos salas pegadas (columnas 2–5 y 6–9): la segunda arranca donde termina la primera
  await startEditing(gm);
  await useTool(gm, "room");
  await drawRoom(gm, [2, 2], [5, 5]);
  await drawRoom(gm, [6, 2], [9, 5]);

  // Una puerta en el borde común: entre la casilla (5, 3) y la (6, 3), o sea en el lado oeste de la (6, 3)
  await useTool(gm, "door");
  const edge = await planPoint(gm, 6, 3, 0, 0.5);
  await gm.mouse.move(edge.x, edge.y);
  await expect(gm.locator("[data-door-highlight]")).toBeAttached();
  await gm.mouse.click(edge.x, edge.y);
  await expect(gm.locator("[data-door]")).toHaveCount(1);

  // Un pin de enemigo ×3 en la primera sala, enlazado a «Capitana Vesna»
  await useTool(gm, "pin");
  await tapPlan(gm, 3, 3);
  const form = gm.locator("[data-pin-form]");
  await expect(form).toBeVisible();
  await form.locator("[data-pin-kind]").selectOption("enemy");
  await form.locator("[data-pin-label]").fill("Guardias");
  await form.locator("[data-pin-quantity]").fill("3");
  await form.getByLabel("Buscar una página").fill("Capitana Vesna");
  await form
    .getByRole("list", { name: "Páginas encontradas" })
    .getByRole("button", { name: "Capitana Vesna", exact: true })
    .click();
  await expect(form.getByText("Página: Capitana Vesna")).toBeVisible();
  await form.locator("[data-pin-save]").click();
  await expect(form).toHaveCount(0);
  await expect(gm.locator("[data-pin-id]")).toHaveCount(1);

  // Fuera del modo edición, al tocar la sala la ficha muestra «Enemigo» con total 3 y el enlace a la página
  await stopEditing(gm);
  await rooms(gm)
    .first()
    .click({ position: { x: 4, y: 4 } });
  await expect(sheet(gm).getByText(/Enemigo\s*Total: 3/)).toBeVisible();
  await expect(sheet(gm).getByRole("link", { name: "Guardias" })).toHaveAttribute(
    "title",
    "Página: Capitana Vesna",
  );

  await removeDungeon(gm, name);
});

test("Mazmorras: una escalera lleva a otro piso y tocarla cambia de piso", async ({ browser }) => {
  test.setTimeout(120_000);
  const name = `Pisos e2e ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  await createDungeon(gm, name);
  await startEditing(gm);
  await useTool(gm, "room");
  await drawRoom(gm, [2, 2], [5, 5]);

  // Un piso nuevo: al crearlo se abre ese piso
  await gm.locator('[data-floor-action="add"]').click();
  await gm.waitForURL(/piso=[0-9a-f-]{36}/);
  const secondFloor = new URL(gm.url()).searchParams.get("piso")!;
  const tabs = gm.getByRole("navigation", { name: "Pisos de la mazmorra" });
  await expect(tabs.getByRole("link", { name: "Piso 2" })).toHaveAttribute("aria-current", "page");

  // De vuelta en el piso 1, una escalera en la sala que lleva al piso 2
  await tabs.getByRole("link", { name: "Piso 1" }).click();
  await expect(tabs.getByRole("link", { name: "Piso 1" })).toHaveAttribute("aria-current", "page");
  await expect(rooms(gm)).toHaveCount(1);
  await useTool(gm, "pin");
  await tapPlan(gm, 3, 3);
  const form = gm.locator("[data-pin-form]");
  await form.locator("[data-pin-kind]").selectOption("stairs");
  await form.locator("[data-pin-floor]").selectOption({ label: "Piso 2" });
  await form.locator("[data-pin-label]").fill("Bajada");
  await form.locator("[data-pin-save]").click();
  await expect(form).toHaveCount(0);
  await expect(gm.locator("[data-pin-id]")).toHaveCount(1);

  // Fuera del modo edición la escalera es un enlace: tocarla cambia de piso
  await stopEditing(gm);
  await gm.getByRole("link", { name: "Escalera a Piso 2" }).click();
  await expect(gm).toHaveURL(new RegExp(`piso=${secondFloor}`));
  await expect(tabs.getByRole("link", { name: "Piso 2" })).toHaveAttribute("aria-current", "page");
  await expect(rooms(gm)).toHaveCount(0); // el piso 2 está vacío

  await removeDungeon(gm, name);
});

test("Mazmorras: generar con la misma semilla deja el mismo plano", async ({ browser }) => {
  test.setTimeout(120_000);
  const name = `Generada e2e ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  await createDungeon(gm, name);
  await startEditing(gm);
  await gm.locator("[data-generate-open]").click();
  const dialog = gm.locator("[data-generate-dialog]");
  await expect(dialog).toBeVisible();
  // (en un piso vacío no hay nada que reemplazar)
  await expect(dialog.locator("[data-generate-warning]")).toHaveCount(0);

  const generate = async () => {
    await dialog.locator("[data-generate-rooms]").fill("6");
    await dialog.locator("[data-generate-seed]").fill("42");
    await expect(dialog.locator("[data-generate-seed]")).toHaveValue("42");
    await dialog.locator("[data-generate-submit]").click();
  };

  await generate();
  // Salas y pasillos: el piso se llena (la cuenta de `[data-room-id]` incluye los pasillos, así que no es la del aviso)
  await expect(rooms(gm)).not.toHaveCount(0);
  await expect(dialog.locator("[data-generate-result]")).toContainText(
    /Se colocaron \d+ (de 6 )?salas|Se colocó 1 sala/,
  );
  await expect(dialog.locator("[data-generate-result]")).toContainText("Semilla usada: 42");
  const firstIds = await roomIds(gm);
  const firstCount = firstIds.length;

  // Con el piso ya lleno avisa que reemplaza; la misma semilla vuelve a dibujar la misma cantidad (otras filas, mismo plano)
  await expect(dialog.locator("[data-generate-warning]")).toBeVisible();
  await generate();
  await expect.poll(async () => (await roomIds(gm)).join(",")).not.toBe(firstIds.join(","));
  expect(await roomIds(gm)).toHaveLength(firstCount);

  await removeDungeon(gm, name);
});

test("Mazmorras: generar un piso con contenido llena las fichas y sin la casilla las deja vacías", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const name = `Contenido e2e ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  await createDungeon(gm, name);
  await startEditing(gm);
  await gm.locator("[data-generate-open]").click();
  const dialog = gm.locator("[data-generate-dialog]");
  const withContent = dialog.locator("[data-generate-content]");
  // El contenido viene marcado por defecto
  await expect(withContent).toBeChecked();
  const generate = async () => {
    await dialog.locator("[data-generate-rooms]").fill("6");
    await dialog.locator("[data-generate-seed]").fill("42");
    await expect(dialog.locator("[data-generate-seed]")).toHaveValue("42");
    await dialog.locator("[data-generate-submit]").click();
    await expect(dialog.locator("[data-generate-result]")).toBeVisible();
  };
  await generate();
  await expect(rooms(gm)).not.toHaveCount(0);
  await expect(gm.locator("[data-pin-id]").first()).toBeVisible();

  // Fuera del modo edición, la ficha de cada sala trae descripción y texto para leer; la del jefe, enemigos
  await stopEditing(gm);
  const count = await rooms(gm).count();
  const sheets: string[] = [];
  for (let index = 0; index < count; index++) {
    const room = rooms(gm).nth(index);
    await room.click({ position: { x: 2, y: 2 } });
    // (la ficha cambia en el mismo momento en que la sala queda elegida)
    await expect(room).toHaveAttribute("data-selected", "true");
    sheets.push((await sheet(gm).textContent()) ?? "");
  }
  expect(sheets.every((text) => text.includes("Descripción"))).toBe(true);
  expect(sheets.every((text) => text.includes("Para leer en voz alta"))).toBe(true);
  // las medidas también se completan («6 m», «4,5 m»)
  expect(sheets.every((text) => /Largo\s*\d+(,5)? m/.test(text))).toBe(true);
  const boss = sheets.find((text) => /Tipo\s*Jefe/.test(text));
  expect(boss).toBeDefined();
  expect(boss).toMatch(/Enemigo\s*Total: \d+/);
  expect(boss).toMatch(/Loot/);

  // Sin la casilla, generar de nuevo deja salas sin contenido
  await startEditing(gm);
  await gm.locator("[data-generate-open]").click();
  await expect(withContent).toBeChecked();
  await withContent.uncheck();
  await generate();
  await expect(gm.locator("[data-pin-id]")).toHaveCount(0);
  await stopEditing(gm);
  await rooms(gm)
    .first()
    .click({ position: { x: 2, y: 2 } });
  await expect(sheet(gm).getByText("Descripción", { exact: true })).toHaveCount(0);
  await expect(sheet(gm).getByText("Para leer en voz alta")).toHaveCount(0);

  await removeDungeon(gm, name);
});

test("Mazmorras: «Generar contenido» en una sala la rellena y, si ya tenía algo, pide confirmación", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const name = `Sala e2e ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  const dialogs: string[] = [];
  gm.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  await createDungeon(gm, name);
  await startEditing(gm);
  await useTool(gm, "room");
  await drawRoom(gm, [2, 2], [5, 5]);

  // Una sala de jefe siempre trae enemigos y botín: así hay pines que mirar
  const description = gm.locator('[data-room-field="description"]');
  const readAloud = gm.locator('[data-room-field="read_aloud"]');
  const generateButton = gm.locator("[data-room-generate]");
  await gm.locator('[data-room-field="room_type"]').selectOption("boss");
  await expect(gm.locator('[data-room-field="room_type"]')).toHaveValue("boss");
  await expect(description).toHaveValue("");

  // Vacía: genera sin pedir confirmación
  await generateButton.click();
  await expect(description).not.toHaveValue("");
  await expect(readAloud).not.toHaveValue("");
  await expect(gm.locator("[data-pin-edit]")).not.toHaveCount(0);
  await expect(generateButton).toBeEnabled();
  expect(dialogs).toEqual([]);
  // (el tipo de sala no se toca)
  await expect(gm.locator('[data-room-field="room_type"]')).toHaveValue("boss");

  // Con texto propio y un pin propio, pide confirmación; si se cancela no cambia nada
  await description.fill("Texto mío");
  await description.blur();
  await expect(description).toHaveValue("Texto mío");
  await gm.locator("[data-pin-add-unplaced]").click();
  const form = gm.locator("[data-pin-form]");
  await form.locator("[data-pin-kind]").selectOption("note");
  await form.locator("[data-pin-label]").fill("Pin propio");
  await form.locator("[data-pin-save]").click();
  await expect(form).toHaveCount(0);
  await expect(gm.getByText("Pin propio")).toBeVisible();

  await generateButton.click();
  await expect.poll(() => dialogs.length).toBe(1);
  expect(dialogs[0]).toContain("Esto reemplaza la descripción");
  await expect(description).toHaveValue("Texto mío");
  await expect(gm.getByText("Pin propio")).toBeVisible();

  // Si se acepta, el texto y los pines propios se reemplazan por lo generado
  gm.removeAllListeners("dialog");
  gm.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void dialog.accept();
  });
  await generateButton.click();
  await expect(description).not.toHaveValue("Texto mío");
  await expect(description).not.toHaveValue("");
  await expect(gm.getByText("Pin propio")).toHaveCount(0);
  await expect(gm.locator("[data-pin-edit]")).not.toHaveCount(0);
  expect(dialogs).toHaveLength(2);
  await expect(gm.locator("[data-dungeon-error]")).toHaveCount(0);

  await removeDungeon(gm, name);
});

test("Mazmorras: arrastrar una sala sobre otra la devuelve a su lugar con el aviso", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const name = `Choque e2e ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  await createDungeon(gm, name);
  await startEditing(gm);
  await useTool(gm, "room");
  await drawRoom(gm, [2, 2], [5, 5]); // columnas 2–5
  await drawRoom(gm, [8, 2], [11, 5]); // columnas 8–11
  await expect(gm.locator("[data-dungeon-error]")).toHaveCount(0);

  // Con Seleccionar, la segunda sala se arrastra 4 casillas a la izquierda: caería sobre la primera
  await useTool(gm, "select");
  const second = rooms(gm).nth(1);
  const startX = await roomX(second);
  const secondId = await second.getAttribute("data-room-id");
  await dragOnPlan(gm, [9, 3], [5, 3]);
  await expect(gm.locator("[data-dungeon-error]")).toContainText("Esa sala se superpone con otra.");
  const same = gm.locator(`[data-room-id="${secondId}"]`);
  await expect.poll(() => roomX(same)).toBe(startX);
  await expect(rooms(gm)).toHaveCount(2);

  await removeDungeon(gm, name);
});

test("Mazmorras: Ana ve en su apartado solo la Cripta (recortada) y la del canario da 404", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  // Control: el GM sí la tiene en el menú y puede abrir la del seed (así los «no» de Ana significan algo)
  const gm = await person(browser, GM);
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  await openSection(gm, "Mundo");
  await expect(
    gm
      .getByRole("complementary", { name: "Navegación" })
      .getByRole("link", { name: /^Cripta de prueba/ }),
  ).toBeVisible();
  await gm.goto(SEED_DUNGEON);
  await expect(gm.getByRole("heading", { name: "Cripta de prueba", level: 1 })).toBeVisible();

  const ana = await person(browser, "ana@wiki.local");
  // (la mazmorra del canario no tiene nada revelado: ni su nombre ni nada suyo puede llegarle a Ana)
  const leaked = watchLeaks(ana, ["CANARIO-mazmorra"]);
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto("/w/eldoria");
  await expect(ana.getByRole("heading", { name: "Eldoria", level: 1 })).toBeVisible();
  // El grupo sale, en Mundo, porque «Los Lobos» ya tiene algo visible; la lista trae solo la Cripta
  await ana.waitForLoadState("networkidle");
  await openSection(ana, "Mundo");
  const list = ana.getByRole("complementary", { name: "Navegación" });
  await expect(list.getByRole("link", { name: /^Cripta de prueba/ })).toBeVisible();
  await expect(list.locator('a[href*="/mazmorras/"]')).toHaveCount(1);
  await ana.goto("/w/eldoria/mazmorras");
  await expect(ana.getByRole("heading", { name: "Mazmorras", level: 1 })).toBeVisible();
  await expect(ana.getByRole("link", { name: "Abrir la mazmorra Cripta de prueba" })).toBeVisible();
  // (la nombran la tarjeta y la lista de la izquierda: todo enlace a una mazmorra es el de la Cripta)
  const links = ana.locator('a[href*="/mazmorras/"]');
  await expect(links).toHaveCount(2);
  for (const link of await links.all()) await expect(link).toHaveAttribute("href", SEED_DUNGEON);
  // La Cripta abre en la vista de jugador (sin editor); la del canario no existe para ella
  // (la pantalla se transmite con 200 aunque sea un 404: se comprueba lo que se ve)
  await ana.goto(SEED_DUNGEON);
  await expect(ana.getByRole("heading", { name: "Cripta de prueba", level: 1 })).toBeVisible();
  await expect(ana.locator("svg[aria-label^='Plano de Cripta de prueba']")).toBeVisible();
  await expect(ana.locator("[data-edit-toggle], [data-direct-toggle]")).toHaveCount(0);
  await ana.goto(CANARY_DUNGEON);
  await expect(ana.getByText("Página no encontrada")).toBeVisible();
  await expect(ana.locator("svg[aria-label^='Plano de']")).toHaveCount(0);
  expect(await leaked()).toEqual([]);
});

test("Mazmorras: el bloque «Mazmorra» muestra el plano al GM y «Mazmorra no disponible» a Ana", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const run = Date.now().toString(36);
  const name = `Bloque e2e ${run}`;
  const title = `Con mazmorra ${run}`;
  const gm = await person(browser, GM);
  const dungeonUrl = await createDungeon(gm, name);
  const dungeonId = dungeonUrl.split("/").pop()!;
  await startEditing(gm);
  await useTool(gm, "room");
  await drawRoom(gm, [2, 2], [5, 5]);
  await playLosLobos(gm);

  // Una página nueva con el bloque «Mazmorra» de esa mazmorra, revelada a Los Lobos
  await gm.goto("/w/eldoria");
  await createPageFromList(gm, title);
  await expect(gm.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  const pageUrl = gm.url();
  await shown(gm).locator("[contenteditable=true]").first().click();
  await gm.keyboard.type("/mazmorra");
  await gm
    .getByRole("listbox", { name: "Bloques" })
    .getByRole("option", { name: "Mazmorra", exact: true })
    .click();
  await shown(gm).getByLabel("Elige qué mazmorra mostrar").selectOption({ label: name });
  const plan = shown(gm).locator("svg[aria-label^='Plano del piso']");
  await expect(plan).toBeVisible();
  await expect(plan.locator("[data-room-id]")).toHaveCount(1);
  await expect(shown(gm).getByRole("link", { name: "Abrir mazmorra" })).toHaveAttribute(
    "href",
    `/w/eldoria/mazmorras/${dungeonId}`,
  );
  await expect(shown(gm).getByText("Autoguardado", { exact: true })).toBeVisible();
  await revealToCurrent(gm);

  // Ana abre la página (revelada): el bloque dice que no está disponible y no trae nada de la mazmorra
  const ana = await person(browser, "ana@wiki.local");
  // (el bloque guarda el id de la mazmorra, que le llega; el nombre y lo que contiene, no)
  const leaked = watchLeaks(ana, [name]);
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(pageUrl);
  await expect(ana.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  await expect(shown(ana).getByText("Mazmorra no disponible")).toBeVisible();
  await expect(ana.locator("svg[aria-label^='Plano del piso']")).toHaveCount(0);
  await expect(shown(ana).getByRole("link", { name: "Abrir mazmorra" })).toHaveCount(0);
  expect(await leaked()).toEqual([]);

  // Se limpia: la página a la papelera y la mazmorra borrada
  await gm.goto(pageUrl);
  await openGmTools(gm);
  await gm.getByRole("button", { name: "Mandar a la papelera" }).click();
  await expect(gm).not.toHaveURL(pageUrl);
  await gm.goto(dungeonUrl);
  await removeDungeon(gm, name);
});
