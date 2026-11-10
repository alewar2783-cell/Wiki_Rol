import { deflateSync } from "node:zlib";
import { type Dialog, expect, type Locator, type Page, test } from "@playwright/test";
import { person, playAsLyra, playLosLobos, shown, signIn, tree, watchLeaks } from "./helpers";

// Los mapas de la F8b de punta a punta, con los usuarios del seed: el GM crea mapas con imágenes reales (PNG de un
// solo color que genera la propia prueba), pone pines y capas, y Ana los ve. Cada prueba crea sus mapas con un nombre
// único y los borra al terminar (el CI siempre empieza de una base limpia; en la local no se acumulan).
const GM = "gm@wiki.local";
const ID = (suffix: string) => `e1d00000-0000-4000-8000-000000000${suffix}`;

// Del seed: un mapa oculto con una capa y un pin ocultos (assets falsos), y un mapa visible con tres pines: a la
// Capitana Vesna, a una página oculta («Oasis de Sal CANARIO-…») y al mapa oculto.
const HIDDEN_MAP = ID("e90");
const HIDDEN_LAYER = ID("e91");
const HIDDEN_PIN = ID("e92");
const VISIBLE_MAP = ID("e93");
const HIDDEN_MAP_ASSET = ID("f93");
const HIDDEN_LAYER_ASSET = ID("f94");
const HIDDEN_PAGE = ID("104");
const NPC = ID("115"); // Capitana Vesna, visible para todos
const VISIBLE_MAP_URL = `/w/eldoria/mapas/${VISIBLE_MAP}`;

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
function solidPng(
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

const MAP_SIZE = { width: 1200, height: 800 };
const mapFile = (color: [number, number, number, number] = [60, 110, 90, 255]) => ({
  name: "mapa.png",
  mimeType: "image/png",
  buffer: solidPng(MAP_SIZE.width, MAP_SIZE.height, color),
});
const layerFile = () => mapFile([200, 200, 255, 128]);

// --- Piezas de la pantalla --------------------------------------------------------------------------------

const region = (page: Page | Locator, mapName: string) =>
  page.getByRole("region", { name: `Mapa: ${mapName}` });
const canvas = (page: Page, mapName: string) => region(page, mapName).locator(".leaflet-container");
const editPanel = (page: Page) =>
  page.getByRole("complementary", { name: "Herramientas de edición del mapa" });
const startEditing = (page: Page) =>
  page.getByRole("button", { name: "Editar", exact: true }).click();
const stopEditing = (page: Page) =>
  page.getByRole("button", { name: "Listo", exact: true }).click();

/** El GM crea un mapa con una imagen (nace oculto) y se queda en su pantalla. Devuelve su id. */
async function createMap(gm: Page, name: string): Promise<string> {
  await gm.goto("/w/eldoria/mapas");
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
async function placePin(gm: Page, mapName: string, dx: number, dy: number, label: string) {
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

/** En el panel del pin: elige la página de destino buscándola por su título. */
async function pointToPage(gm: Page, search: string, title: string) {
  const panel = editPanel(gm);
  await panel.getByLabel("Buscar una página").fill(search);
  await panel
    .getByRole("list", { name: "Páginas encontradas" })
    .getByRole("button", { name: title, exact: true })
    .click();
  await expect(panel.getByText(`Lleva a la página: ${title}`)).toBeVisible();
}

/** Revela lo que contiene `scope` (un mapa, una capa o un pin) a la partida «Los Lobos». */
async function revealToLosLobos(scope: Locator) {
  await scope.getByRole("radio", { name: "Revelar a…" }).check();
  await scope
    .getByRole("checkbox", { name: "Los Lobos (La guerra del norte)", exact: true })
    .check();
}

/** El GM borra el mapa que tiene abierto (Ajustes → Borrar el mapa) y vuelve a la lista. */
async function removeMap(gm: Page, name: string) {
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
async function center(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const setMarker = (page: Page) =>
  page.evaluate(() => {
    (window as Window & { __marker?: number }).__marker = 1;
  });
const readMarker = (page: Page) =>
  page.evaluate(() => (window as Window & { __marker?: number }).__marker);

// --- Pruebas ------------------------------------------------------------------------------------------------

test("Mapas: el GM crea un mapa con una imagen, pone un pin que enlaza a una página y sube una capa", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const run = Date.now().toString(36);
  const name = `Mapa de prueba ${run}`;
  const gm = await person(browser, GM);
  await createMap(gm, name);

  // El mapa nace oculto: aparece en la lista del GM con su insignia
  await gm.goto("/w/eldoria/mapas");
  await expect(gm.getByRole("link", { name: new RegExp(`${name}.*Oculto`) })).toBeVisible();
  await gm.getByRole("link", { name: new RegExp(name) }).click();
  await expect(gm.getByRole("heading", { name, level: 1 })).toBeVisible();

  // Un clic en el mapa, en modo edición, pone un pin; se le da etiqueta y una página de destino
  await startEditing(gm);
  await placePin(gm, name, 0, 0, `Puerto Niebla ${run}`);
  await pointToPage(gm, "Capitana", "Capitana Vesna");

  // Una capa de imagen con su nombre
  const panel = editPanel(gm);
  await panel.getByRole("tab", { name: "Capas" }).click();
  const form = panel.getByRole("form", { name: "Añadir capa" });
  await form.getByLabel("Nombre de la capa").fill(`Niebla ${run}`);
  await form.getByLabel("Imagen de la capa").setInputFiles(layerFile());
  await form.getByRole("button", { name: "Añadir capa" }).click();
  await expect(panel.getByRole("textbox", { name: "Nombre de la capa" }).first()).toHaveValue(
    `Niebla ${run}`,
  );
  await expect(region(gm, name).getByRole("checkbox", { name: `Niebla ${run}` })).toBeChecked();
  await stopEditing(gm);

  // Todo se guardó: tras recargar siguen el pin (que lleva a la página) y la capa
  await gm.reload();
  const pin = region(gm, name).locator("a.wiki-map-pin", { hasText: `Puerto Niebla ${run}` });
  await expect(pin).toBeVisible();
  await expect(pin).toHaveAttribute("href", /\/p\/.*00000115$/);
  await expect(region(gm, name).getByRole("checkbox", { name: `Niebla ${run}` })).toBeChecked();
  await expect(region(gm, name).locator("img.leaflet-image-layer")).toHaveCount(2);

  await removeMap(gm, name);
});

test("Mapas: Ana ve solo lo revelado, prende y apaga una capa y ve ??? en un pin hacia una página oculta", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const run = Date.now().toString(36);
  const name = `Mapa revelado ${run}`;
  const shownLayer = `Niebla ${run}`;
  const hiddenLayer = `Capa secreta ${run}`;
  const shownPin = `Atalaya ${run}`;
  const hiddenPin = `Escondite ${run}`;

  // El GM prepara el mapa: una capa y un pin revelados a Los Lobos, y otra capa y otro pin que siguen ocultos
  const gm = await person(browser, GM);
  await playLosLobos(gm);
  await createMap(gm, name);
  await startEditing(gm);
  const panel = editPanel(gm);
  await placePin(gm, name, -120, 0, shownPin);
  await revealToLosLobos(panel);
  await placePin(gm, name, 120, 0, hiddenPin); // nace oculto
  await panel.getByRole("tab", { name: "Capas" }).click();
  for (const layer of [shownLayer, hiddenLayer]) {
    const form = panel.getByRole("form", { name: "Añadir capa" });
    await form.getByLabel("Nombre de la capa").fill(layer);
    await form.getByLabel("Imagen de la capa").setInputFiles(layerFile());
    await form.getByRole("button", { name: "Añadir capa" }).click();
    await expect(region(gm, name).getByRole("checkbox", { name: layer })).toBeChecked();
  }
  await revealToLosLobos(
    panel.getByRole("listitem").filter({ has: gm.locator(`input[value="${shownLayer}"]`) }),
  );
  await panel.getByRole("tab", { name: "Ajustes" }).click();
  await revealToLosLobos(panel);
  // (se espera a que lo último llegue al servidor: Ana lo pide enseguida)
  await gm.waitForLoadState("networkidle");

  // Ana, jugando a Lyra, ve el mapa con lo revelado y nada más
  const ana = await person(browser, "ana@wiki.local");
  const leaks = watchLeaks(ana, [
    hiddenPin,
    hiddenLayer,
    "CANARIO-",
    "Oasis de Sal",
    HIDDEN_PAGE,
    HIDDEN_MAP,
    HIDDEN_LAYER,
  ]);
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto("/w/eldoria/mapas");
  await expect(ana.getByRole("link", { name: new RegExp(name) })).toBeVisible();
  await ana.getByRole("link", { name: new RegExp(name) }).click();
  await expect(ana.getByRole("heading", { name, level: 1 })).toBeVisible();
  const mine = region(ana, name);
  await expect(mine.locator(".wiki-map-pin__label", { hasText: shownPin })).toBeVisible();
  await expect(mine.locator(".wiki-map-pin__label", { hasText: hiddenPin })).toHaveCount(0);
  await expect(mine.getByRole("checkbox", { name: hiddenLayer })).toHaveCount(0);
  // Un jugador no tiene herramientas de edición
  await expect(ana.getByRole("button", { name: "Editar", exact: true })).toHaveCount(0);

  // Prender y apagar la capa: la base y la capa son dos imágenes; sin la capa queda una
  const layerBox = mine.getByRole("checkbox", { name: shownLayer });
  const images = mine.locator("img.leaflet-image-layer");
  await expect(layerBox).toBeChecked();
  await expect(images).toHaveCount(2);
  await layerBox.uncheck();
  await expect(images).toHaveCount(1);
  await layerBox.check();
  await expect(images).toHaveCount(2);

  // El mapa visible del seed: el pin hacia una página oculta y el pin hacia el mapa oculto son «???» sin enlace
  await ana.goto(VISIBLE_MAP_URL);
  const seed = region(ana, "Mapa de Eldoria");
  await expect(seed.locator("a.wiki-map-pin", { hasText: "Capitana Vesna" })).toBeVisible();
  const masked = seed.locator("span.wiki-map-pin", { hasText: "???" });
  await expect(masked).toHaveCount(2);
  await expect(seed.locator(".wiki-map-pin", { hasText: "Fortaleza" })).toHaveCount(0);
  await expect(seed.locator(".wiki-map-pin", { hasText: "Entrada secreta" })).toHaveCount(0);
  await expect(masked.first().locator("xpath=ancestor-or-self::a")).toHaveCount(0);

  expect(await leaks()).toEqual([]);

  await gm.goto(`/w/eldoria/mapas/${await mapIdOf(gm, name)}`);
  await removeMap(gm, name);
});

/** El id de un mapa de la lista del GM, por su nombre. */
async function mapIdOf(gm: Page, name: string): Promise<string> {
  await gm.goto("/w/eldoria/mapas");
  const href = await gm.getByRole("link", { name: new RegExp(name) }).getAttribute("href");
  return href!.split("/").pop()!;
}

test("Mapas: pasar el ratón sobre un pin de página abre la vista previa y el clic abre la página", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(VISIBLE_MAP_URL);
  const pin = region(ana, "Mapa de Eldoria").locator(`a.wiki-map-pin[data-mention-id="${NPC}"]`);
  await expect(pin).toBeVisible();
  // (con la página ya lista: la tarjeta y la navegación se enganchan al terminar de cargar)
  await ana.waitForLoadState("networkidle");
  await setMarker(ana);

  // Al pasar el ratón: la tarjeta de la página (la misma de las menciones)
  await pin.hover();
  const card = ana.getByRole("dialog", { name: "Capitana Vesna" });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Todo el puerto la conoce por su voz de trueno.");

  // El clic abre la página SIN recargar el documento (así el audio persistente no se corta)
  await pin.click();
  await expect(ana).toHaveURL(/\/p\/capitana-vesna-00000115$/);
  await expect(ana.getByRole("heading", { name: "Capitana Vesna", level: 1 })).toBeVisible();
  expect(await readMarker(ana)).toBe(1);

  // Volver al mapa y llegar al pin con el teclado (Tab) y abrirlo con Enter: tampoco recarga
  await ana.goBack();
  await expect(region(ana, "Mapa de Eldoria")).toBeVisible();
  await expect(pin).toBeVisible();
  await ana.waitForLoadState("networkidle");
  await canvas(ana, "Mapa de Eldoria").focus();
  let focused = false;
  for (let step = 0; step < 12 && !focused; step++) {
    await ana.keyboard.press("Tab");
    focused = await pin.evaluate((element) => element === document.activeElement);
  }
  expect(focused).toBe(true);
  await ana.keyboard.press("Enter");
  await expect(ana).toHaveURL(/\/p\/capitana-vesna-00000115$/);
  await expect(ana.getByRole("heading", { name: "Capitana Vesna", level: 1 })).toBeVisible();
  expect(await readMarker(ana)).toBe(1);
});

test("Mapas: un pin hacia otro mapa lo abre y deja un enlace para volver", async ({ browser }) => {
  test.setTimeout(150_000);
  const run = Date.now().toString(36);
  const from = `Mapa de origen ${run}`;
  const to = `Mapa de destino ${run}`;
  const gm = await person(browser, GM);
  await createMap(gm, to);
  const fromId = await createMap(gm, from);

  // En el mapa de origen: un pin cuyo destino es el otro mapa
  await startEditing(gm);
  await placePin(gm, from, 0, 0, `Hacia el destino ${run}`);
  await editPanel(gm).getByLabel("Mapa destino").selectOption({ label: to });
  await expect(editPanel(gm).getByText(`Lleva al mapa: ${to}`)).toBeVisible();
  await stopEditing(gm);
  await gm.reload();

  const pin = region(gm, from).locator("a.wiki-map-pin", { hasText: `Hacia el destino ${run}` });
  await expect(pin).toBeVisible();
  await gm.waitForLoadState("networkidle");
  await setMarker(gm);
  // Al pasar el ratón sale el nombre del mapa de destino
  await pin.hover();
  await expect(gm.locator(".leaflet-tooltip", { hasText: to })).toBeVisible();

  // El clic abre el otro mapa (sin recargar) con «Volver a …»; el enlace regresa al de origen
  await pin.click();
  await expect(gm).toHaveURL(new RegExp(`/mapas/[0-9a-f-]{36}\\?desde=${fromId}$`));
  await expect(gm.getByRole("heading", { name: to, level: 1 })).toBeVisible();
  expect(await readMarker(gm)).toBe(1);
  await gm.getByRole("link", { name: `Volver a ${from}` }).click();
  await expect(gm).toHaveURL(new RegExp(`/mapas/${fromId}$`));
  await expect(gm.getByRole("heading", { name: from, level: 1 })).toBeVisible();
  expect(await readMarker(gm)).toBe(1);

  await removeMap(gm, from);
  await gm.goto(`/w/eldoria/mapas/${await mapIdOf(gm, to)}`);
  await removeMap(gm, to);
});

test("Mapas: arrastrar un pin en modo edición no navega", async ({ browser }) => {
  test.setTimeout(120_000);
  const run = Date.now().toString(36);
  const name = `Mapa de arrastre ${run}`;
  const gm = await person(browser, GM);
  const mapId = await createMap(gm, name);
  await startEditing(gm);
  await placePin(gm, name, -100, -60, `Mover ${run}`);
  await pointToPage(gm, "Capitana", "Capitana Vesna"); // con destino: si navegara, se notaría
  await gm.waitForLoadState("networkidle");
  await setMarker(gm);

  const pin = region(gm, name).locator(".wiki-map-pin", { hasText: `Mover ${run}` });
  const before = await center(pin);
  await gm.mouse.move(before.x, before.y);
  await gm.mouse.down();
  await gm.mouse.move(before.x + 40, before.y + 20, { steps: 8 });
  await gm.mouse.move(before.x + 90, before.y + 50, { steps: 8 });
  await gm.mouse.up();

  // Sigue en el mapa (sin recargar) y el pin se movió donde se soltó
  await expect.poll(async () => (await center(pin)).x).toBeGreaterThan(before.x + 70);
  await expect(gm).toHaveURL(new RegExp(`/mapas/${mapId}$`));
  expect(await readMarker(gm)).toBe(1);
  const moved = await center(pin);
  expect(Math.abs(moved.x - (before.x + 90))).toBeLessThan(6);
  expect(Math.abs(moved.y - (before.y + 50))).toBeLessThan(6);

  // La nueva posición quedó guardada: tras recargar (y volver a editar, con el mismo encaje) el pin sigue ahí
  await gm.reload();
  await startEditing(gm);
  await expect(pin).toBeVisible();
  await expect
    .poll(
      async () =>
        Math.abs((await center(pin)).x - moved.x) + Math.abs((await center(pin)).y - moved.y),
    )
    .toBeLessThan(8);

  await removeMap(gm, name);
});

test("Mapas: el bloque «Mapa» se ve en una página y lleva al mapa", async ({ browser }) => {
  test.setTimeout(90_000);
  const gm = await person(browser, GM);
  await gm.goto("/w/eldoria");
  const title = `Con mapa ${Date.now().toString(36)}`;
  await tree(gm).getByRole("button", { name: "Nueva página" }).click();
  await tree(gm).getByLabel("Título").fill(title);
  await tree(gm).getByRole("button", { name: "Crear" }).click();
  await expect(gm.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  const pageUrl = gm.url();

  await shown(gm).locator("[contenteditable=true]").first().click();
  await gm.keyboard.type("/mapa");
  await gm
    .getByRole("listbox", { name: "Bloques" })
    .getByRole("option", { name: "Mapa", exact: true })
    .click();
  await shown(gm).getByLabel("Elige qué mapa mostrar").selectOption({ label: "Mapa de Eldoria" });
  await expect(region(shown(gm), "Mapa de Eldoria")).toBeVisible();
  await expect(shown(gm).getByText("Autoguardado", { exact: true })).toBeVisible();

  // Tras recargar, el bloque sigue ahí y su enlace abre el mapa (sin recargar el documento)
  await gm.goto(pageUrl);
  await expect(gm.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  await expect(region(shown(gm), "Mapa de Eldoria")).toBeVisible();
  await gm.waitForLoadState("networkidle");
  await setMarker(gm);
  await shown(gm).getByRole("link", { name: "Abrir mapa" }).click();
  await expect(gm).toHaveURL(new RegExp(`/mapas/${VISIBLE_MAP}$`));
  await expect(gm.getByRole("heading", { name: "Mapa de Eldoria", level: 1 })).toBeVisible();
  expect(await readMarker(gm)).toBe(1);
});

test("Mapas: el service worker descarga la imagen una sola vez", async ({ browser }) => {
  test.setTimeout(180_000);
  const name = `Mapa guardado ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  // Descargas REALES de Storage de la imagen completa. (Los pedidos de «¿hay permiso?» con redirect: manual no
  // descargan nada: solo se cuentan los que terminaron.) La miniatura de la lista no cuenta.
  const downloads: string[] = [];
  gm.context().on("requestfinished", (request) => {
    const url = request.url();
    if (url.includes("/storage/v1/object/sign/") && !url.includes("_thumb")) downloads.push(url);
  });
  await gm.goto("/w/eldoria/mapas");
  // el worker tiene que estar activo y controlando la pestaña antes de la primera imagen
  await gm.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => gm.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);

  const mapId = await createMap(gm, name);
  const mapUrl = `/w/eldoria/mapas/${mapId}`;
  const baseImage = region(gm, name).locator("img.leaflet-image-layer").first();
  const assetId = (await baseImage.getAttribute("src"))!.split("/").pop()!;
  const cachedPaths = () =>
    gm.evaluate(async () =>
      (await (await caches.open("wiki-audio-v1")).keys()).map(
        (request) => new URL(request.url).pathname,
      ),
    );
  const decoded = () =>
    gm.evaluate(
      () =>
        (document.querySelector("img.leaflet-image-layer") as HTMLImageElement | null)
          ?.naturalWidth ?? 0,
    );

  await expect.poll(cachedPaths).toContain(`/w/eldoria/mapa/${assetId}`);
  expect(downloads).toHaveLength(1);

  // recargar la pantalla: la imagen sale de la caché, sin descargar nada más
  await gm.reload();
  await expect(region(gm, name)).toBeVisible();
  await expect.poll(decoded).toBeGreaterThan(0);
  expect(downloads).toHaveLength(1);

  // el GM revela el mapa a todos…
  const reveal = async (option: "Todos los jugadores" | "Oculto (solo tú)") => {
    await gm.goto(mapUrl);
    await startEditing(gm);
    await editPanel(gm).getByRole("tab", { name: "Ajustes" }).click();
    await editPanel(gm).getByRole("radio", { name: option }).check();
    await gm.waitForLoadState("networkidle");
    await gm.reload(); // y se comprueba que quedó guardado
    await startEditing(gm);
    await editPanel(gm).getByRole("tab", { name: "Ajustes" }).click();
    await expect(editPanel(gm).getByRole("radio", { name: option })).toBeChecked();
  };
  const switchTo = async (email: string) => {
    await gm.context().clearCookies();
    await signIn(gm, email);
  };
  await reveal("Todos los jugadores");

  // …y Ana, en el mismo dispositivo, tiene permiso: ve la imagen guardada, sin otra descarga
  await switchTo("ana@wiki.local");
  await gm.goto(mapUrl);
  await expect(region(gm, name)).toBeVisible();
  await expect.poll(decoded).toBeGreaterThan(0);
  expect(downloads).toHaveLength(1);

  // el GM vuelve a ocultarlo: Ana ya no tiene permiso → 404 y se borra lo guardado
  await switchTo(GM);
  await reveal("Oculto (solo tú)");
  await switchTo("ana@wiki.local");
  await gm.goto("/w/eldoria");
  const status = await gm.evaluate(
    async (id) => (await fetch(`/w/eldoria/mapa/${id}`)).status,
    assetId,
  );
  expect(status).toBe(404);
  await expect.poll(cachedPaths).not.toContain(`/w/eldoria/mapa/${assetId}`);
  expect(downloads).toHaveLength(1);

  await switchTo(GM);
  await gm.goto(mapUrl);
  await removeMap(gm, name);
});

test("Mapas (canario): un mapa, una capa o un pin ocultos nunca llegan a Ana ni a Bruno", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const markers = [
    "CANARIO-mapa-oculto",
    "CANARIO-capa-oculta",
    "CANARIO-pin-oculto",
    HIDDEN_MAP,
    HIDDEN_LAYER,
    HIDDEN_PIN,
    HIDDEN_MAP_ASSET,
    HIDDEN_LAYER_ASSET,
  ];
  // lo que está detrás del pin «Fortaleza» (una página de Arena)
  const pageMarkers = ["Oasis de Sal", "CANARIO-5d1f0c2e", HIDDEN_PAGE];

  // Control: el GM sí lo recibe todo (el detector funciona)
  const gm = await person(browser, GM);
  const gmSeen = watchLeaks(gm, markers);
  await gm.goto("/w/eldoria/mapas");
  await expect(gm.getByRole("link", { name: /CANARIO-mapa-oculto/ })).toBeVisible();
  await gm.goto(`/w/eldoria/mapas/${HIDDEN_MAP}`);
  await expect(gm.getByRole("heading", { name: "CANARIO-mapa-oculto", level: 1 })).toBeVisible();
  await expect(
    region(gm, "CANARIO-mapa-oculto").locator(".wiki-map-pin__label", {
      hasText: "CANARIO-pin-oculto",
    }),
  ).toBeVisible();
  await gm.goto(VISIBLE_MAP_URL);
  await expect(
    region(gm, "Mapa de Eldoria").locator(".wiki-map-pin__label", { hasText: "Fortaleza" }),
  ).toBeVisible();

  for (const email of ["ana@wiki.local", "bruno@wiki.local"]) {
    const isAna = email.startsWith("ana");
    const player = await person(browser, email);
    // (Bruno juega también en Arena con Kael, y esa partida sí ve la página oculta del pin «Fortaleza»: lo que hay
    // detrás de ese pin solo se vigila para Ana. Lo del mapa, la capa y el pin ocultos, para los dos.)
    const leaks = watchLeaks(player, isAna ? [...markers, ...pageMarkers, "CANARIO-"] : markers);
    if (isAna) {
      await player.goto("/w/eldoria");
      await playAsLyra(player);
    }

    // La lista solo trae el mapa visible
    await player.goto("/w/eldoria/mapas");
    await expect(player.getByRole("heading", { name: "Mapas", level: 1 })).toBeVisible();
    await expect(player.getByRole("link", { name: "Mapa de Eldoria" })).toBeVisible();
    await expect(player.getByText("CANARIO-mapa-oculto")).toHaveCount(0);

    // El mapa visible: el pin a la Capitana Vesna sí. El pin al mapa oculto es «???» sin enlace; el de la página
    // oculta también para Ana (Bruno la ve: es de su partida de Arena)
    await player.goto(VISIBLE_MAP_URL);
    const seed = region(player, "Mapa de Eldoria");
    await expect(seed.locator("a.wiki-map-pin", { hasText: "Capitana Vesna" })).toBeVisible();
    await expect(seed.locator(".wiki-map-pin", { hasText: "Entrada secreta" })).toHaveCount(0);
    await expect(seed.locator("span.wiki-map-pin", { hasText: "???" })).toHaveCount(isAna ? 2 : 1);
    await expect(seed.locator("a.wiki-map-pin")).toHaveCount(isAna ? 1 : 2);
    await expect(seed.locator(".wiki-map-pin", { hasText: "Fortaleza" })).toHaveCount(
      isAna ? 0 : 1,
    );

    // Pedir el mapa oculto escribiendo su dirección: «no encontrado» (en otra pestaña, sin vigilar:
    // la dirección que se escribió está en la propia respuesta)
    const probe = await player.context().newPage();
    await probe.goto(`/w/eldoria/mapas/${HIDDEN_MAP}`);
    await expect(probe.getByText("Página no encontrada")).toBeVisible();
    expect(await probe.content()).not.toContain("CANARIO-mapa-oculto");
    await probe.close();

    // Y las imágenes ocultas (la del mapa y la de la capa): 404
    for (const asset of [HIDDEN_MAP_ASSET, HIDDEN_LAYER_ASSET]) {
      const direct = await player.request.get(`/w/eldoria/mapa/${asset}`, { maxRedirects: 0 });
      expect(direct.status(), `${email} ${asset}`).toBe(404);
    }
    expect(await leaks(), email).toEqual([]);
  }
  expect((await gmSeen()).length).toBeGreaterThan(0);
});
