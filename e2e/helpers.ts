import { deflateSync } from "node:zlib";
import { type Browser, type Dialog, expect, type Locator, type Page } from "@playwright/test";

// Piezas que comparten varios e2e (audio, mapas, editor de imágenes, canario). Cada archivo `.spec.ts` es independiente: lo que no
// se reutiliza fuera de él se queda en el propio archivo.
export const PASSWORD = "wiki-local-1234"; // solo existe en la base local (supabase/seed.sql)

export async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/panel");
}

/** Una persona con su propio navegador (contexto aparte) y la sesión ya iniciada. */
export async function person(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, email);
  return page;
}

export const tree = (page: Page) => page.getByRole("navigation", { name: "Páginas" });
/** La página abierta. (Next guarda las anteriores ocultas en el HTML para volver rápido.) */
export const shown = (page: Page) => page.locator("article").filter({ visible: true });

/**
 * Abre el menú de contexto de la barra: mundo y partida en curso o personaje («context»), o el ojito de «Ver como» («viewAs»).
 * En el celular los dos viven en la hoja de «Partida, ajustes y cuenta». Si lo buscado ya está a la vista no hace nada.
 */
export async function openContext(page: Page, target: "context" | "viewAs" = "context") {
  const wanted =
    target === "viewAs"
      ? page.getByLabel(/^Ver como$/)
      : page.getByRole("group", { name: "Partida", exact: true });
  if (await wanted.filter({ visible: true }).count()) return;
  const opener = target === "viewAs" ? "Cambiar la vista" : "Cambiar de mundo o partida";
  await page
    .getByRole("button", { name: new RegExp(`^(${opener}|Partida, ajustes y cuenta)$`) })
    .filter({ visible: true })
    .first()
    .click();
}

/** Cierra el menú de contexto: en el celular es una hoja que tapa la barra de abajo. */
export async function closeContext(page: Page) {
  const sheet = page.getByRole("dialog", { name: "Partida, ajustes y cuenta" });
  if (await sheet.isVisible())
    await sheet.getByRole("button", { name: "Cerrar", exact: true }).click();
  else await page.keyboard.press("Escape");
}

/**
 * Deja a la vista el panel de dados con su registro. En PC ya está abierto; en el celular se toca el dado flotante.
 * Devuelve el panel.
 */
export async function openDice(page: Page) {
  const dock = page.getByRole("complementary", { name: "Dados", exact: true });
  const opener = page.getByRole("button", { name: "Dados", exact: true });
  await dock.or(opener).first().waitFor();
  // Una tirada también los abre sola, y puede ganarle a este clic: se reintenta
  await expect(async () => {
    if (!(await dock.isVisible()))
      await opener.filter({ visible: true }).first().click({ timeout: 2_000 });
    await expect(dock).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  return dock;
}

/** Cierra la hoja de dados del celular; en PC el panel queda fijo y no hay nada que cerrar. */
export async function closeDice(scope: Page | Locator) {
  const close = scope.getByRole("button", { name: "Cerrar los dados" });
  if (await close.isVisible()) await close.click();
}

/** Agranda la lista de la izquierda si está achicada (al abrir el mundo sin ventanas queda así). */
async function expandList(page: Page) {
  const small = page.getByRole("complementary", { name: "Lista achicada" });
  // Tocar un apartado también la agranda, y puede ganarle a este clic: se reintenta hasta que no quede achicada
  await expect(async () => {
    if (await small.isVisible())
      await small.getByRole("button", { name: "Agrandar la lista" }).click({ timeout: 2_000 });
    await expect(small).toBeHidden({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/** Deja a la vista la lista de «Wiki» (el árbol de páginas), abriéndola o agrandándola si hace falta. */
export async function openWikiList(page: Page) {
  const pages = page.getByRole("navigation", { name: "Páginas" });
  if (await pages.isVisible()) return;
  await expandList(page);
  if (await pages.isVisible()) return;
  await section(page, "Wiki").click();
  await expandList(page);
}

/** «Añadir» de la barra de la línea de tiempo: «Nuevo evento», «Marcar inicio de campaña»… */
export async function addToTimeline(gm: Page, what: string) {
  const tools = gm.getByRole("toolbar", { name: "Herramientas de la línea" });
  await tools.getByRole("button", { name: "Añadir", exact: true }).click();
  await tools.getByRole("button", { name: what, exact: true }).click();
}

/**
 * Pasa la página abierta a edición: el GM entra leyéndola. No hace nada si ya se está editando (lo recién creado, lo
 * vacío, los borradores de plantilla y los resúmenes de sesión se abren así).
 */
export async function editPage(page: Page) {
  const button = shown(page).locator("[data-page-mode]");
  await button.waitFor();
  if ((await button.getAttribute("data-page-mode")) === "reading") {
    // (antes de que la página responda, el clic se pierde: se reintenta)
    await expect(async () => {
      if ((await button.getAttribute("data-page-mode")) === "reading")
        await button.click({ timeout: 2_000 });
      await expect(button).toHaveAttribute("data-page-mode", "editing", { timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
  }
}

/** Crea una página con «Tarjeta», «Crear sin tipo», de la barra de abajo de la lista de la izquierda (nace oculta) y espera a que se abra. */
export async function createPageFromList(page: Page, title: string) {
  await openWikiList(page);
  const list = page.getByRole("complementary", { name: "Navegación" });
  const blank = list.getByRole("button", { name: "Crear sin tipo" });
  const titleField = list.getByLabel("Título");
  // Al terminar de cambiar de pantalla el menú se cierra: si pasó justo en el medio, se vuelve a abrir
  await expect(async () => {
    if (!(await blank.isVisible()))
      await list.getByRole("button", { name: "Tarjeta", exact: true }).click({ timeout: 2_000 });
    await blank.click({ timeout: 2_000 });
    await expect(titleField).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await titleField.fill(title);
  await list.getByRole("button", { name: "Crear", exact: true }).click();
}

const section = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Apartados" })
    .getByRole("button", { name })
    .filter({ visible: true });

/** Abre un apartado de la barra («Personajes», «Mundo»…) y deja su lista a la vista, agrandada. */
export async function openSection(page: Page, name: string) {
  await section(page, name).click();
  await expandList(page);
}

/** El enlace a la ficha de un personaje, en «Personajes»: en PC, el de la lista; en el celular, el de la pantalla. */
const sheetLink = (page: Page, character: string) =>
  page.locator('a[href*="/fichas/"]').filter({ hasText: character, visible: true }).first();

/** Abre las carpetas cerradas de la lista (Fichas, Diarios): los enlaces de adentro no se ven hasta entonces. */
async function openFolders(page: Page) {
  const closed = page
    .getByRole("complementary", { name: "Navegación" })
    .locator("details:not([open]) > summary");
  while ((await closed.count()) > 0) await closed.first().click();
}

/** Abre la ficha de un personaje desde «Personajes» y deja la lista en «Wiki», como estaba (en el celular no hace falta: la lista se cierra sola). */
export async function openSheet(page: Page, character: string, restoreList = true) {
  await section(page, "Personajes").click();
  await expandList(page);
  await openFolders(page);
  await sheetLink(page, character).click();
  // Cada apartado tiene su propia ventana: volver a «Wiki» sacaría de la ficha. La lista queda en «Personajes».
  void restoreList;
}

/** La dirección de la ficha de un personaje (sin abrirla). */
export async function sheetHref(page: Page, character: string): Promise<string> {
  await section(page, "Personajes").click();
  await expandList(page);
  await openFolders(page);
  const href = (await sheetLink(page, character).getAttribute("href")) as string;
  await section(page, "Wiki").click();
  return href;
}

/** Ajustes → Campañas con Los Lobos abierta (cada partida se despliega tocando su renglón). Devuelve la ventana. */
export async function openLobosSettings(gm: Page): Promise<Locator> {
  await gm.goto("/w/eldoria/ajustes?s=campanas");
  await gm.waitForLoadState("networkidle");
  const dialog = gm.getByRole("dialog", { name: /^Ajustes del mundo/ });
  const row = dialog.getByRole("button", { name: /^Los Lobos/ });
  if ((await row.getAttribute("aria-expanded")) === "false") await row.click();
  return dialog;
}

/**
 * La dirección de la ficha de un personaje de Los Lobos, vista por el GM en Ajustes → Campañas (un popup, fuera de `main`).
 * Si todavía no tiene ficha, la crea.
 */
export async function lobosSheetHref(gm: Page, character: string): Promise<string> {
  const dialog = await openLobosSettings(gm);
  const lobos = dialog
    .locator("div")
    .filter({ has: gm.getByText("Los Lobos", { exact: true }) })
    .filter({ has: gm.getByRole("list") })
    .last();
  const row = lobos.getByRole("listitem").filter({ hasText: character }).first();
  await expect(row).toBeVisible();
  if (!(await row.getByRole("link", { name: "Ficha", exact: true }).isVisible())) {
    // (crear la ficha está dentro del personaje, que también se despliega)
    await row.getByRole("button", { expanded: false }).first().click();
    await row.getByRole("button", { name: /Crear ficha/ }).click();
  }
  const link = row.getByRole("link", { name: "Ficha", exact: true });
  await expect(link).toBeVisible({ timeout: 15_000 });
  const href = await link.getAttribute("href");
  expect(href).toMatch(/\/w\/eldoria\/fichas\//);
  return href as string;
}

/** La columna «Partida» del selector de la barra (abrirlo antes con openContext). */
const playthroughColumn = (page: Page) =>
  page.getByRole("group", { name: "Partida", exact: true }).filter({ visible: true });

/** La partida marcada en el selector («Los Lobos»), o "" si no hay ninguna. Abre el selector. */
export async function currentPlaythrough(page: Page): Promise<string> {
  await openContext(page);
  const pressed = playthroughColumn(page).locator('button[aria-pressed="true"]');
  return (await pressed.count()) ? ((await pressed.textContent()) ?? "").trim() : "";
}

/**
 * Elige en el selector de la barra la partida que se llama así (o ninguna, con null: solo el GM) y espera a que el
 * servidor la guarde. Si está en otra campaña, primero elige la campaña. Devuelve si hubo que cambiarla.
 */
export async function choosePlaythrough(page: Page, name: string | null): Promise<boolean> {
  await page.waitForLoadState("networkidle");
  if ((await currentPlaythrough(page)) === (name ?? "")) return false;
  const column = playthroughColumn(page);
  const target = column.getByRole("button", { name: name ?? "Sin partida en curso", exact: true });
  if (!(await target.count())) {
    const campaigns = page
      .getByRole("group", { name: "Campaña", exact: true })
      .filter({ visible: true })
      .getByRole("button");
    for (let i = 0; i < (await campaigns.count()) && !(await target.count()); i++) {
      await campaigns.nth(i).click();
    }
  }
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST"),
    target.click(),
  ]);
  return true;
}

/** El GM juega en «Los Lobos» (en una base limpia no hay partida en curso) para poder revelarle cosas. */
export async function playLosLobos(gm: Page) {
  await gm.goto("/w/eldoria");
  // (con la página ya lista: elegir antes de tiempo no llega a guardarse)
  await gm.waitForLoadState("networkidle");
  if (await choosePlaythrough(gm, "Los Lobos")) await gm.reload();
  else await closeContext(gm);
}

/** Elige el personaje con el que se juega («Lyra · Los Lobos») y espera a que el servidor lo guarde. */
export async function playAs(page: Page, label: string) {
  const [character, playthrough] = label.split(" · ") as [string, string];
  await choosePlaythrough(page, playthrough);
  await openContext(page);
  const button = page
    .getByRole("group", { name: "Juegas como", exact: true })
    .filter({ visible: true })
    .getByRole("button", { name: character, exact: true });
  await expect(button).toBeVisible();
  if ((await button.getAttribute("aria-pressed")) !== "true") {
    await Promise.all([
      page.waitForResponse((response) => response.request().method() === "POST"),
      button.click(),
    ]);
  }
  await closeContext(page);
}

/** Ana juega a Lyra en «Los Lobos» (en una base limpia puede no tener personaje activo). */
export const playAsLyra = (page: Page) => playAs(page, "Lyra · Los Lobos");

/**
 * Apunta todas las respuestas que contengan alguno de los textos vigilados (se revisan al final).
 * Se leen al terminar cada petición: así el cuerpo ya llegó entero (las respuestas en
 * streaming que el navegador corta al navegar nunca "terminan" y no se pueden leer).
 */
export function watchLeaks(page: Page, markers: string[] = ["CANARIO-"]) {
  const leaks: string[] = [];
  const reads: Promise<void>[] = [];
  page.on("requestfinished", (request) => {
    reads.push(
      (async () => {
        // Si el navegador ya se cerró (fin del test), esa respuesta ya no cuenta: el test terminó
        // de revisar antes. Sin el catch, el error sale fuera del test y lo marca como fallido.
        const response = await request.response().catch(() => null);
        const body = await response?.text().catch(() => ""); // redirecciones: sin cuerpo
        const found = markers.find((marker) => body?.includes(marker));
        if (found) leaks.push(`${response?.status()} ${request.url()} (${found})`);
      })(),
    );
  });
  return async () => {
    await Promise.all(reads);
    return leaks;
  };
}

// --- Imágenes -------------------------------------------------------------------------------------------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** Un PNG de un solo color (RGBA, 8 bits): lo bastante real para que el navegador lo decodifique y lo pase a WebP. */
export function solidPng(
  width: number,
  height: number,
  [r, g, b, a]: [number, number, number, number],
): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8 bits por canal
  header[9] = 6; // RGBA
  const row = Buffer.alloc(1 + width * 4); // filtro 0 + los píxeles
  for (let x = 0; x < width; x++) row.set([r, g, b, a], 1 + x * 4);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

export const MAP_SIZE = { width: 1200, height: 800 };
export const mapFile = (color: [number, number, number, number] = [60, 110, 90, 255]) => ({
  name: "mapa.png",
  mimeType: "image/png",
  buffer: solidPng(MAP_SIZE.width, MAP_SIZE.height, color),
});

// --- Piezas de la pantalla --------------------------------------------------------------------------------

export const region = (page: Page | Locator, mapName: string) =>
  page.getByRole("region", { name: `Mapa: ${mapName}` });
export const canvas = (page: Page, mapName: string) =>
  region(page, mapName).locator(".leaflet-container");
export const editPanel = (page: Page) =>
  page.getByRole("complementary", { name: "Herramientas de edición del mapa" });
export const startEditing = (page: Page) =>
  page.getByRole("button", { name: "Editar", exact: true }).click();
export const stopEditing = (page: Page) =>
  page.getByRole("button", { name: "Listo", exact: true }).click();

/** El GM crea un mapa con una imagen (nace oculto) y se queda en su pantalla. Devuelve su id. */
export async function createMap(gm: Page, name: string): Promise<string> {
  await gm.goto("/w/eldoria/mapas");
  await gm.locator("[data-new-map]").filter({ visible: true }).click();
  const form = gm.getByRole("form", { name: "Nuevo mapa" });
  await form.getByLabel("Nombre del mapa").fill(name);
  await form.getByLabel("Imagen del mapa").setInputFiles(mapFile());
  await form.getByRole("button", { name: "Crear mapa" }).click();
  await gm.waitForURL(/\/mapas\/[0-9a-f-]{36}$/);
  await expect(gm.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(region(gm, name)).toBeVisible();
  return gm.url().split("/").pop()!;
}

/** En modo edición: un clic en el mapa pone un pin (a `dx`,`dy` píxeles del centro) y se le da etiqueta. */
export async function placePin(gm: Page, mapName: string, dx: number, dy: number, label: string) {
  const area = canvas(gm, mapName);
  // (con la imagen puesta: el mapa ya encajó la imagen y un clic antes de tiempo cae fuera de ella)
  await expect(area.locator("img.leaflet-image-layer").first()).toBeVisible();
  const box = (await area.boundingBox())!;
  await gm.mouse.click(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy);
  const field = editPanel(gm).getByLabel("Etiqueta");
  // (el pin nuevo trae la etiqueta vacía: si el panel aún muestra el pin anterior, escribir aquí se lo cambiaría)
  await expect(field).toHaveValue("");
  await field.fill(label);
  await field.press("Enter");
  await expect(area.locator(".wiki-map-pin__label", { hasText: label })).toBeVisible();
}

/** El GM borra el mapa que tiene abierto (Ajustes → Borrar el mapa) y vuelve a la lista. */
export async function removeMap(gm: Page, name: string) {
  const handle = (dialog: Dialog) =>
    dialog.type() === "prompt" ? dialog.accept(name) : dialog.accept();
  gm.on("dialog", handle);
  if (!(await editPanel(gm).isVisible())) await startEditing(gm);
  await editPanel(gm).getByRole("tab", { name: "Ajustes" }).click();
  await editPanel(gm).getByRole("button", { name: "Borrar el mapa" }).click();
  await gm.waitForURL(/\/mapas$/);
  gm.off("dialog", handle);
  await expect(gm.getByRole("link", { name, exact: false })).toHaveCount(0);
}

/** El centro de un elemento en la pantalla. */
export async function center(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Los recursos y estados viven en «Ahora en juego»: con lugar es una columna abierta; en una ficha angosta es un botón, y se
 * abre si está cerrado.
 */
export async function openNow(page: Page) {
  const button = page.getByRole("button", { name: /^Ahora en juego/ }).filter({ visible: true });
  const column = page.getByRole("complementary", { name: "Ahora en juego", exact: true });
  await button.or(column).filter({ visible: true }).first().waitFor();
  if ((await button.count()) === 0) return;
  if ((await button.first().getAttribute("aria-expanded")) === "false")
    await button.first().click();
}

/** Prende «Editar» en la ficha: se ven los ajustes de cada campo, «Público» y «Agregar campo». */
export async function arrangeSheet(page: Page) {
  const button = page.getByRole("button", { name: "Editar", exact: true });
  if (await button.isVisible()) await button.click();
}

/** Abre sumar y restar de una barra (las barras arrancan compactas). */
export async function openBar(page: Page, label: string) {
  const toggle = page.getByRole("button", { name: `Sumar o restar ${label}`, exact: true }).first();
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
}

/** Muestra la pestaña Mini-fichas, que arranca apagada si el personaje no tiene ninguna. */
export async function showMinisTab(page: Page) {
  const tab = page.getByRole("tab", { name: "Mini-fichas" });
  if (!(await tab.isVisible())) {
    await page.getByRole("button", { name: /Pestaña/ }).click();
    await page.getByRole("button", { name: "Mini-fichas", exact: true }).click();
  }
  await tab.click();
}

/** Abre la ventana de una zona del equipamiento (Cabeza, Cuerpo, Brazos, Armas, Piernas, Reliquias). */
export async function openZone(page: Page, zone: string): Promise<Locator> {
  const dialog = page.getByRole("dialog", { name: `Equipado en ${zone}` });
  if (!(await dialog.isVisible())) {
    await page.locator(`[data-equipment-zone=${zone.toLowerCase()}]`).first().click();
  }
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function closeZone(page: Page) {
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: /^Equipado en / })).toHaveCount(0);
}

/** Lo que dice un espacio («1/2»), mirado en la ventana de su zona. */
export async function expectSlot(page: Page, zone: string, key: string, text: string) {
  const dialog = await openZone(page, zone);
  await expect(dialog.locator(`[data-sheet-slot=${key}]`)).toContainText(text);
  await closeZone(page);
}

/** Pasa a la pestaña Estadísticas: los atributos y sus tiradas viven ahí, no en el Resumen. */
export async function openStats(page: Page) {
  await page.getByRole("tab", { name: "Estadísticas", exact: true }).click();
  await expect(page.getByRole("tabpanel", { name: "Estadísticas" })).toBeVisible();
}

/** Abre una ventanita del GM en la página: «Cambiar el ícono», «Compartir», «Imagen de la página»… */
export async function openPageMenu(gm: Page, name: string | RegExp) {
  const button = shown(gm).getByRole("button", { name }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
}

/**
 * Abre el cajón «Herramientas del GM» de la cápsula de la página (siempre arranca cerrado) y, si se pide, una de sus filas:
 * «Renombrar», «Mover», «Ámbito»… Lo que está en «Más» no tiene fila. Devuelve el cajón.
 */
export async function openGmTools(gm: Page, row?: string): Promise<Locator> {
  await openPageMenu(gm, "Herramientas del GM");
  const drawer = shown(gm).getByRole("dialog", { name: /^Página · / });
  if (row)
    await drawer
      .locator("summary")
      .filter({ has: gm.getByText(row, { exact: true }) })
      .click();
  return drawer;
}

/** Con el ojito de la cabecera, revela la página a Los Lobos (la partida en curso). */
export async function revealToCurrent(gm: Page) {
  await openPageMenu(gm, /^Visibilidad:/);
  await gm.getByRole("button", { name: "Revelar a la partida en curso (Los Lobos)" }).click();
  await expect(gm.getByText("Ya está revelada a Los Lobos")).toBeVisible();
  await gm.keyboard.press("Escape");
}

// --- El panel de una habilidad o de un objeto: abre para leer --------------------------------------------

/** Pasa el panel a «Editar» (lo recién creado ya se abre así). */
export async function editData(panel: Locator) {
  const edit = panel.getByRole("button", { name: "Editar", exact: true });
  await edit
    .or(panel.getByRole("button", { name: "Listo", exact: true }))
    .first()
    .waitFor();
  if (await edit.isVisible()) await edit.click();
}

/** Despliega una parte de la edición («Costo, usos y avisos», «Efectos», «Bonos a la ficha (opcional)»). */
export async function openPart(panel: Locator, title: string) {
  await editData(panel);
  const part = panel.locator("details").filter({
    has: panel.page().locator("summary").getByText(title, { exact: true }),
  });
  if ((await part.first().getAttribute("open")) === null)
    await part.first().locator("summary").first().click();
}

/** La pastilla de un efecto temporal en «Efectos de estado»; dice cuánto le queda («3 t»). */
export const tempChip = (page: Page, name: string) =>
  page
    .getByRole("region", { name: "Efectos de estado" })
    .getByRole("button", { name: new RegExp(`^Cambiar ${name} \\(`) });

/** Quita un efecto temporal que está corriendo: tocar su pastilla y el tacho. */
export async function removeTemp(page: Page, name: string) {
  const zone = page.getByRole("region", { name: "Efectos de estado" });
  await tempChip(page, name).first().click();
  await zone
    .getByRole("group", { name: `Efecto ${name}` })
    .getByRole("button", { name: `Quitar ${name}` })
    .click();
}

/** El panel de la página (la ventana entera, con su X) donde está abierto un objeto o una habilidad. */
export const partPanel = (page: Page, name: string) =>
  page
    .locator("section[data-panel]")
    .filter({ has: page.getByRole("article", { name, exact: true }) });

/** Cierra el panel de un objeto o una habilidad con su X: la ficha de al lado queda como estaba. */
export async function closePart(page: Page, name: string) {
  await partPanel(page, name).getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(page.getByRole("article", { name, exact: true })).toHaveCount(0);
}
