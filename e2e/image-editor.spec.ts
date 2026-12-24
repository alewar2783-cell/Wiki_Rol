import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  center,
  createMap,
  createPageFromList,
  editPanel,
  mapFile,
  openGmTools,
  person,
  placePin,
  playAsLyra,
  playLosLobos,
  region,
  removeMap,
  revealToCurrent,
  shown,
  solidPng,
  startEditing,
  watchLeaks,
  editPage,
} from "./helpers";

// El editor de imágenes de la F9a de punta a punta, con los usuarios del seed: el GM edita la imagen de un bloque y la
// base de un mapa (PNG de un solo color que genera la propia prueba), y Ana y Bruno no pueden ni abrir el editor ni
// recibir lo que el GM anotó. Cada prueba crea su página o su mapa con un nombre único y lo borra al terminar (el CI
// siempre empieza de una base limpia). Ojo: cada «Aplicar» deja un archivo (asset) y una fila de `image_edits` que la
// app no sabe borrar; en la base local se acumulan.
const GM = "gm@wiki.local";
const ID = (suffix: string) => `e1d00000-0000-4000-8000-000000000${suffix}`;

// Del seed: una edición oculta del GM (assets falsos, sin archivo), con un bloque `image` oculto en la página del NPC.
const NPC_PAGE = `/w/eldoria/p/${ID("115")}`;
const HIDDEN_BLOCK = ID("b91");
const HIDDEN_ORIGINAL = ID("f96");
const HIDDEN_RESULT = ID("f97");
const HIDDEN_NOTE = "CANARIO-anotacion-oculta";

const SIZE = { width: 1200, height: 800 };
// verde oscuro: el trazo rojo del pincel se distingue del fondo con cualquier filtro
const pngFile = () => ({
  name: "foto.png",
  mimeType: "image/png",
  buffer: solidPng(SIZE.width, SIZE.height, [40, 110, 90, 255]),
});

// --- Piezas de la pantalla --------------------------------------------------------------------------------

const stage = (page: Page) => page.getByRole("group", { name: "Lienzo del editor de imágenes" });
const apply = (page: Page) => page.getByRole("button", { name: "Aplicar", exact: true });
const editImage = (page: Page) =>
  shown(page).getByRole("link", { name: "Editar imagen", exact: true });
const blockImage = (page: Page) => shown(page).locator("figure img");
const editorUrl = /\/imagen\/[0-9a-f-]{36}\/editar\?/;

/** La URL de un archivo sin la firma que cambia en cada petición: sirve para saber de qué archivo se trata. */
const fileOf = (src: string | null) => (src ?? "").split("?")[0];

/** Los píxeles rojos (el trazo del pincel, #ef4444) que hay dibujados en el lienzo del editor. */
const redPixels = (page: Page) =>
  page.evaluate(() => {
    const group = document.querySelector(
      '[role="group"][aria-label="Lienzo del editor de imágenes"]',
    );
    let count = 0;
    for (const canvas of group?.querySelectorAll("canvas") ?? []) {
      const context = canvas.getContext("2d");
      if (!context || canvas.width === 0 || canvas.height === 0) continue;
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < data.length; i += 4) {
        if (data[i]! > 200 && data[i + 1]! < 110 && data[i + 2]! < 110 && data[i + 3]! > 200)
          count++;
      }
    }
    return count;
  });

/** El GM crea una página con un bloque de imagen ya subido (1200 × 800) y guardado. Devuelve su título y su dirección. */
async function pageWithImage(gm: Page, title: string) {
  await gm.goto("/w/eldoria");
  await createPageFromList(gm, title);
  await expect(gm.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  const url = gm.url();
  await shown(gm).locator("[contenteditable=true]").first().click();
  await gm.keyboard.type("/imagen");
  await gm
    .getByRole("listbox", { name: "Bloques" })
    .getByRole("option", { name: "Imagen", exact: true })
    .click();
  await shown(gm).locator('input[type="file"]').first().setInputFiles(pngFile());
  await expect(blockImage(gm)).toBeVisible();
  await expect(shown(gm).getByText("Autoguardado", { exact: true })).toBeVisible();
  return { title, url };
}

/** Manda la página a la papelera (nada queda en el árbol de la base local). */
async function trashPage(gm: Page, url: string) {
  await gm.goto(url);
  await openGmTools(gm);
  await gm.getByRole("button", { name: "Mandar a la papelera" }).click();
  await expect(gm).not.toHaveURL(url);
}

/** En el editor: un trazo de pincel en diagonal sobre el lienzo. */
async function drawStroke(page: Page) {
  await page.getByRole("button", { name: "Pincel", exact: true }).click();
  const box = (await stage(page).boundingBox())!;
  const at = (fx: number, fy: number) => [box.x + box.width * fx, box.y + box.height * fy] as const;
  await page.mouse.move(...at(0.2, 0.3));
  await page.mouse.down();
  await page.mouse.move(...at(0.5, 0.5), { steps: 10 });
  await page.mouse.move(...at(0.8, 0.4), { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => redPixels(page)).toBeGreaterThan(0);
}

/** Abre el editor de la imagen del bloque (desde la página) y espera al lienzo. */
async function openEditor(gm: Page) {
  await editImage(gm).click();
  await gm.waitForURL(editorUrl);
  await expect(stage(gm)).toBeVisible();
}

const NOT_FOUND = "Página no encontrada";

/**
 * Vigila el texto visible de la pantalla desde ahora: si «Página no encontrada» llega a mostrarse aunque sea un
 * instante (p. ej. la ruta del editor al refrescarse mientras se vuelve a la página), queda apuntado en la ventana.
 * La navegación de Next no recarga la ventana, así que la marca sobrevive hasta que se lee.
 */
const watchNotFound = (page: Page) =>
  page.evaluate((text) => {
    const w = window as unknown as { __notFound?: boolean; __nfObserver?: MutationObserver };
    w.__notFound = false;
    w.__nfObserver?.disconnect();
    const check = () => {
      if (document.body.innerText.includes(text)) w.__notFound = true;
    };
    w.__nfObserver = new MutationObserver(check);
    w.__nfObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
    check();
  }, NOT_FOUND);
const sawNotFound = (page: Page) =>
  page.evaluate(() => (window as unknown as { __notFound?: boolean }).__notFound === true);

/**
 * Aplica y espera a volver a la página. Entre pulsar «Aplicar» y llegar a la dirección de la página la pantalla
 * nunca debe enseñar «Página no encontrada» (el refresco del servidor de la ruta del editor podía hacerlo).
 */
async function applyAndReturn(gm: Page, pageUrl: string) {
  await watchNotFound(gm);
  await apply(gm).click();
  await gm.waitForURL(pageUrl);
  await expect(shown(gm).getByRole("heading", { level: 1 })).toBeVisible();
  expect(await sawNotFound(gm), "«Página no encontrada» se vio al aplicar").toBe(false);
}

/** Escribe el pie del bloque de imagen y espera a que el autoguardado lo mande al servidor. */
async function typeCaption(gm: Page, caption: string) {
  const field = shown(gm).getByLabel("Pie de imagen (opcional)");
  const saved = gm.waitForResponse((response) => response.request().method() === "POST");
  await field.fill(caption);
  await saved;
  await expect(shown(gm).getByText("Autoguardado", { exact: true })).toBeVisible();
}

/** Dónde está un pin dentro de la imagen del mapa: fracción del ancho y del alto (0–1). */
async function pinInImage(pin: Locator, image: Locator) {
  const at = await center(pin);
  const box = (await image.boundingBox())!;
  return { fx: (at.x - box.x) / box.width, fy: (at.y - box.y) / box.height };
}

const naturalSize = (page: Page, selector: string) =>
  page.evaluate((css) => {
    const img = document.querySelector<HTMLImageElement>(css);
    return img ? `${img.naturalWidth}x${img.naturalHeight}` : "none";
  }, selector);

// --- Pruebas ------------------------------------------------------------------------------------------------

test("Editor de imágenes: el GM dibuja y aplica sepia en una imagen de bloque, reabre, descarga y vuelve a la original", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const gm = await person(browser, GM);
  const { url: pageUrl } = await pageWithImage(gm, `Con imagen ${Date.now().toString(36)}`);
  const firstFile = fileOf(await blockImage(gm).getAttribute("src"));
  expect(firstFile).not.toBe("");

  // Editar: pincel + sepia + Aplicar. Se entra por la dirección legible: la barra y el router coinciden, así `volver`
  // es el mismo la segunda vez (una página recién creada se abre con la dirección corta y solo cambia la barra).
  await expect(gm).toHaveURL(/\/p\/con-imagen-/); // la barra ya pasó a la dirección legible
  await gm.reload(); // y ahora el router también la usa
  await editPage(gm);
  await openEditor(gm);
  const firstEditor = gm.url();
  await expect(apply(gm)).toBeDisabled(); // sin cambios todavía
  await drawStroke(gm);
  await gm.getByRole("switch", { name: "Sepia", exact: true }).check();
  await expect(apply(gm)).toBeEnabled();
  await applyAndReturn(gm, pageUrl);

  // El bloque muestra otro archivo, de las mismas medidas (sin recargar, y también tras recargar)
  await expect
    .poll(async () => fileOf(await blockImage(gm).getAttribute("src")))
    .not.toBe(firstFile);
  const editedFile = fileOf(await blockImage(gm).getAttribute("src"));
  await expect
    .poll(() => naturalSize(gm, "article figure img"), { message: "medidas del archivo nuevo" })
    .toBe(`${SIZE.width}x${SIZE.height}`);
  await gm.reload();
  await editPage(gm);
  await expect(blockImage(gm)).toBeVisible();
  expect(fileOf(await blockImage(gm).getAttribute("src"))).toBe(editedFile);
  await expect
    .poll(() => naturalSize(gm, "article figure img"))
    .toBe(`${SIZE.width}x${SIZE.height}`);

  // Reabrir: el filtro sigue encendido y el trazo sigue dibujado; sin cambios nuevos, Aplicar queda apagado
  await openEditor(gm);
  await expect(gm.getByRole("switch", { name: "Sepia", exact: true })).toBeChecked();
  await expect.poll(() => redPixels(gm)).toBeGreaterThan(0);
  await expect(apply(gm)).toBeDisabled();
  await expect(gm.getByRole("button", { name: "Volver a la original" })).toBeVisible();

  // Descargar: un archivo .webp
  const [download] = await Promise.all([
    gm.waitForEvent("download"),
    gm.getByRole("button", { name: "Descargar", exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.webp$/);

  // Volver a la original (desde el editor): el bloque vuelve a su primer archivo
  gm.once("dialog", (dialog) => void dialog.accept());
  await gm.getByRole("button", { name: "Volver a la original" }).click();
  await gm.waitForURL(pageUrl);
  await expect.poll(async () => fileOf(await blockImage(gm).getAttribute("src"))).toBe(firstFile);
  await expect(shown(gm).getByRole("button", { name: "Volver a la original" })).toHaveCount(0);

  // Regresión de Activity: el MISMO editor de la primera vez (la imagen original) nace de cero, sin quedarse en
  // «Aplicando…», sin el dibujo de antes y sin el filtro
  await openEditor(gm);
  expect(gm.url()).toBe(firstEditor);
  await expect(gm.getByRole("button", { name: "Aplicando…" })).toHaveCount(0);
  await expect(apply(gm)).toBeDisabled();
  await expect(gm.getByRole("button", { name: "Cancelar", exact: true })).toBeEnabled();
  await expect(gm.getByRole("switch", { name: "Sepia", exact: true })).not.toBeChecked();
  expect(await redPixels(gm)).toBe(0);
  await gm.getByRole("button", { name: "Cancelar", exact: true }).click();
  await gm.waitForURL(pageUrl);

  await trashPage(gm, pageUrl);
});

test("Editor de imágenes: escribir el pie tras aplicar no devuelve la imagen vieja, y «Volver a la original» del bloque tampoco se pierde", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const gm = await person(browser, GM);
  const { url: pageUrl } = await pageWithImage(gm, `Pie tras editar ${Date.now().toString(36)}`);
  const firstFile = fileOf(await blockImage(gm).getAttribute("src"));

  // Aplicar (sepia). La pantalla de la página sigue montada, oculta, mientras se edita
  await openEditor(gm);
  await gm.getByRole("switch", { name: "Sepia", exact: true }).check();
  await applyAndReturn(gm, pageUrl);
  await expect
    .poll(async () => fileOf(await blockImage(gm).getAttribute("src")))
    .not.toBe(firstFile);
  const editedFile = fileOf(await blockImage(gm).getAttribute("src"));

  // Escribir un pie MANDA el contenido entero del bloque: si la pantalla se hubiera quedado con la imagen vieja,
  // aquí el servidor volvería a ella. Tras recargar tienen que seguir la imagen editada y el pie
  await typeCaption(gm, "Pie después de aplicar");
  await gm.reload();
  await editPage(gm);
  await expect(blockImage(gm)).toBeVisible();
  expect(fileOf(await blockImage(gm).getAttribute("src"))).toBe(editedFile);
  await expect(shown(gm).getByLabel("Pie de imagen (opcional)")).toHaveValue(
    "Pie después de aplicar",
  );

  // «Volver a la original» desde el propio bloque (no desde el editor): la original, sin recargar…
  gm.once("dialog", (dialog) => void dialog.accept());
  await shown(gm).getByRole("button", { name: "Volver a la original" }).click();
  await expect.poll(async () => fileOf(await blockImage(gm).getAttribute("src"))).toBe(firstFile);
  await expect(shown(gm).getByRole("button", { name: "Volver a la original" })).toHaveCount(0);
  await expect(shown(gm).getByLabel("Pie de imagen (opcional)")).toHaveValue(
    "Pie después de aplicar",
  );

  // …y otro pie encima no la deshace: tras recargar siguen la original y el pie nuevo
  await typeCaption(gm, "Pie después de volver");
  await gm.reload();
  await editPage(gm);
  await expect(blockImage(gm)).toBeVisible();
  expect(fileOf(await blockImage(gm).getAttribute("src"))).toBe(firstFile);
  await expect(shown(gm).getByLabel("Pie de imagen (opcional)")).toHaveValue(
    "Pie después de volver",
  );

  await trashPage(gm, pageUrl);
});

test("Editor de imágenes: editar una capa del mapa cambia solo el archivo de esa capa (ni la base ni los pines)", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const run = Date.now().toString(36);
  const name = `Mapa con capa ${run}`;
  const layer = `Niebla ${run}`;
  const gm = await person(browser, GM);
  const mapId = await createMap(gm, name);
  const mapUrl = `/w/eldoria/mapas/${mapId}`;
  const images = region(gm, name).locator("img.leaflet-image-layer");
  /** Los archivos (sin firma) de la base y la capa, en cualquier orden. */
  const files = async () =>
    (await images.evaluateAll((els) => els.map((el) => (el as HTMLImageElement).src)))
      .map((src) => fileOf(src))
      .sort();

  // Un pin y una capa translúcida
  await startEditing(gm);
  await placePin(gm, name, -60, -80, "Atalaya");
  const panel = editPanel(gm);
  await panel.getByRole("tab", { name: "Capas" }).click();
  const form = panel.getByRole("form", { name: "Añadir capa" });
  await form.getByLabel("Nombre de la capa").fill(layer);
  await form.getByLabel("Imagen de la capa").setInputFiles(mapFile([200, 200, 255, 128]));
  await form.getByRole("button", { name: "Añadir capa" }).click();
  await expect(region(gm, name).getByRole("checkbox", { name: layer })).toBeChecked();
  await expect(images).toHaveCount(2);
  const before = await files();
  expect(new Set(before).size).toBe(2);

  // Editar la capa: sepia y Aplicar
  await panel.getByRole("link", { name: "Editar imagen", exact: true }).click();
  await gm.waitForURL(editorUrl);
  await expect(stage(gm)).toBeVisible();
  await gm.getByRole("switch", { name: "Sepia", exact: true }).check();
  await watchNotFound(gm);
  await apply(gm).click();
  await gm.waitForURL(mapUrl);
  await expect(region(gm, name)).toBeVisible();
  expect(await sawNotFound(gm), "«Página no encontrada» se vio al aplicar").toBe(false);

  // Una de las dos imágenes es otra (la capa) y la otra sigue siendo la misma (la base)
  const changed = async () => {
    const after = await files();
    return { count: after.length, kept: after.filter((file) => before.includes(file)).length };
  };
  await expect.poll(changed).toEqual({ count: 2, kept: 1 });
  if (!(await panel.isVisible())) await startEditing(gm);
  await panel.getByRole("tab", { name: "Capas" }).click();
  await expect(panel.getByRole("button", { name: "Volver a la original" })).toBeVisible();
  await expect(region(gm, name).getByRole("checkbox", { name: layer })).toBeChecked();
  await expect
    .poll(() =>
      images.evaluateAll((els) =>
        els.map(
          (el) =>
            `${(el as HTMLImageElement).naturalWidth}x${(el as HTMLImageElement).naturalHeight}`,
        ),
      ),
    )
    .toEqual([`${SIZE.width}x${SIZE.height}`, `${SIZE.width}x${SIZE.height}`]);

  // Tras recargar sigue todo igual: los mismos dos archivos, la capa prendida y el pin en su sitio
  const edited = await files();
  await gm.reload();
  await expect(
    region(gm, name).locator(".wiki-map-pin__label", { hasText: "Atalaya" }),
  ).toBeVisible();
  await expect(region(gm, name).getByRole("checkbox", { name: layer })).toBeChecked();
  await expect(images).toHaveCount(2);
  expect(await files()).toEqual(edited);

  await removeMap(gm, name);
});

test("Editor de imágenes: aplicar un filtro a la base de un mapa no mueve los pines ni cambia las medidas", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const name = `Mapa a editar ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  const mapId = await createMap(gm, name);
  const mapUrl = `/w/eldoria/mapas/${mapId}`;
  const baseImage = region(gm, name).locator("img.leaflet-image-layer").first();
  const baseSrc = (await baseImage.getAttribute("src"))!;

  await startEditing(gm);
  await placePin(gm, name, -60, -80, "Atalaya");
  const pin = region(gm, name).locator(".wiki-map-pin", { hasText: "Atalaya" });
  await editPanel(gm).getByRole("tab", { name: "Ajustes" }).click();
  await expect(baseImage).toBeVisible();
  const before = await pinInImage(pin, baseImage);

  // Editar la base: blanco y negro
  await editPanel(gm).getByRole("link", { name: "Editar imagen base", exact: true }).click();
  await gm.waitForURL(editorUrl);
  await expect(stage(gm)).toBeVisible();
  await gm.getByRole("switch", { name: "Blanco y negro", exact: true }).check();
  await apply(gm).click();
  await gm.waitForURL(mapUrl);
  await expect(region(gm, name)).toBeVisible();

  // La base es otro archivo, de las mismas medidas, y el pin sigue en el mismo sitio de la pantalla
  await expect.poll(async () => await baseImage.getAttribute("src")).not.toBe(baseSrc);
  await expect
    .poll(() => naturalSize(gm, "img.leaflet-image-layer"))
    .toBe(`${SIZE.width}x${SIZE.height}`);
  if (!(await editPanel(gm).isVisible())) await startEditing(gm);
  await editPanel(gm).getByRole("tab", { name: "Ajustes" }).click();
  await expect(pin).toBeVisible();
  // El pin conserva sus coordenadas en la imagen (misma fracción de ancho y alto). (Al volver al mapa sin recargar, el
  // mapa puede quedar con otro zoom —lo mismo pasa tras ir a otra página y volver—: por eso se mide dentro de la imagen.)
  await expect
    .poll(async () => {
      const after = await pinInImage(pin, baseImage);
      return Math.abs(after.fx - before.fx) + Math.abs(after.fy - before.fy);
    })
    .toBeLessThan(0.01);

  // Tras recargar (con las medidas guardadas) el pin sigue en el mismo lugar de la imagen
  await gm.reload();
  await expect(pin).toBeVisible();
  await expect
    .poll(async () => {
      const after = await pinInImage(pin, baseImage);
      return Math.abs(after.fx - before.fx) + Math.abs(after.fy - before.fy);
    })
    .toBeLessThan(0.01);
  await expect
    .poll(() => naturalSize(gm, "img.leaflet-image-layer"))
    .toBe(`${SIZE.width}x${SIZE.height}`);

  await removeMap(gm, name);
});

test("Editor de imágenes: Ana ve la imagen nueva pero no el botón, y ni ella ni Bruno abren el editor", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const gm = await person(browser, GM);
  const { url: pageUrl } = await pageWithImage(gm, `Imagen para Ana ${Date.now().toString(36)}`);

  // El GM edita (sepia) y revela la página a Los Lobos
  await openEditor(gm);
  const editorHref = new URL(gm.url()).pathname + new URL(gm.url()).search;
  await gm.getByRole("switch", { name: "Sepia", exact: true }).check();
  await applyAndReturn(gm, pageUrl);
  await expect.poll(async () => fileOf(await blockImage(gm).getAttribute("src"))).not.toBe("");
  await expect(shown(gm).getByText("Autoguardado", { exact: true })).toBeVisible();
  await playLosLobos(gm);
  await gm.goto(pageUrl);
  await revealToCurrent(gm);
  const editedFile = fileOf(await blockImage(gm).getAttribute("src"));

  // Ana: ve la imagen editada, sin botones del editor
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(pageUrl);
  await expect(blockImage(ana)).toBeVisible();
  expect(fileOf(await blockImage(ana).getAttribute("src"))).toBe(editedFile);
  await expect
    .poll(() => naturalSize(ana, "article figure img"))
    .toBe(`${SIZE.width}x${SIZE.height}`);
  await expect(editImage(ana)).toHaveCount(0);
  await expect(shown(ana).getByRole("button", { name: "Volver a la original" })).toHaveCount(0);

  // Escribir la dirección del editor: «no encontrado» para Ana y para Bruno
  const bruno = await person(browser, "bruno@wiki.local");
  for (const player of [ana, bruno]) {
    // (la pantalla de «no encontrado» llega con estado 200 porque la página ya empezó a enviarse: lo que cuenta es
    // que Ana y Bruno no reciben el editor)
    await player.goto(editorHref);
    await expect(player.getByText("Página no encontrada")).toBeVisible();
    await expect(player.getByRole("button", { name: "Aplicar", exact: true })).toHaveCount(0);
  }

  await trashPage(gm, pageUrl);
});

test("Editor de imágenes (canario): una anotación oculta del GM nunca llega a Ana ni a Bruno", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const markers = [HIDDEN_NOTE, "CANARIO-imagen", HIDDEN_BLOCK, HIDDEN_ORIGINAL, HIDDEN_RESULT];
  // la dirección del editor de la imagen oculta, tal como la armaría el botón del bloque oculto
  const hiddenEditor = (asset: string) =>
    `/w/eldoria/imagen/${asset}/editar?para=bloque:${HIDDEN_BLOCK}&pagina=${ID("115")}&volver=${encodeURIComponent(NPC_PAGE)}`;

  // Control: el GM sí recibe el bloque oculto (su pie lleva CANARIO-…): el detector funciona. (La anotación en sí solo
  // viaja por la pantalla del editor, que necesita el archivo real en Storage: el asset del seed es falso. Que solo el
  // GM lee `image_edits` lo prueba pgTAP; que a Ana y Bruno les da 404 el editor de una imagen real, la prueba anterior.)
  const gm = await person(browser, GM);
  const gmSeen = watchLeaks(gm, markers);
  await gm.goto(NPC_PAGE);
  await expect(gm.getByRole("heading", { name: "Capitana Vesna", level: 1 })).toBeVisible();
  expect((await gmSeen()).length).toBeGreaterThan(0);

  for (const email of ["ana@wiki.local", "bruno@wiki.local"]) {
    const player = await person(browser, email);
    const leaks = watchLeaks(player, markers);
    await player.goto("/w/eldoria");
    if (email.startsWith("ana")) await playAsLyra(player);

    // La página del NPC (donde está el bloque oculto) y los mapas
    await player.goto(NPC_PAGE);
    await expect(player.getByRole("heading", { name: "Capitana Vesna", level: 1 })).toBeVisible();
    await expect(player.getByText("CANARIO-imagen")).toHaveCount(0);
    await player.goto("/w/eldoria/mapas");
    await expect(player.getByRole("heading", { name: "Mapas", level: 1 })).toBeVisible();

    // Pedir el editor de la imagen oculta (resultado y original), escribiendo la dirección: 404 sin nada dentro
    for (const asset of [HIDDEN_RESULT, HIDDEN_ORIGINAL]) {
      const direct = await player.request.get(hiddenEditor(asset), { maxRedirects: 0 });
      expect(await direct.text(), `${email} ${asset}`).not.toContain(HIDDEN_NOTE);
    }
    // (en otra pestaña, sin vigilar: la dirección que se escribió está en la propia respuesta)
    const probe = await player.context().newPage();
    await probe.goto(hiddenEditor(HIDDEN_RESULT));
    await expect(probe.getByText("Página no encontrada")).toBeVisible();
    expect(await probe.content()).not.toContain(HIDDEN_NOTE);
    await probe.close();

    expect(await leaks(), email).toEqual([]);
  }
});

test("Una imagen se baja una sola vez por dispositivo y se borra al cerrar sesión", async ({
  browser,
}) => {
  const gm = await person(browser, GM);
  const { url } = await pageWithImage(gm, `Guardada ${Date.now().toString(36)}`);
  await gm.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => gm.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
  const keys = () =>
    gm.evaluate(async () => {
      if (!(await caches.has("wiki-imagenes-v1"))) return [];
      return (await (await caches.open("wiki-imagenes-v1")).keys()).map((one) => one.url);
    });

  await gm.goto(url);
  await expect(blockImage(gm)).toBeVisible();
  const file = fileOf(await blockImage(gm).getAttribute("src"))!;
  await expect.poll(keys).toContain(file); // sin la firma

  // Se cambia lo guardado por otra imagen: si al volver se ve esa, no se pidió de nuevo
  await gm.evaluate(async (key) => {
    const canvas = new OffscreenCanvas(7, 5);
    canvas.getContext("2d");
    const cache = await caches.open("wiki-imagenes-v1");
    await cache.put(key, new Response(await canvas.convertToBlob()));
  }, file);
  await gm.goto("/w/eldoria");
  await gm.goto(url);
  await expect
    .poll(() => blockImage(gm).evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(7);

  await trashPage(gm, url);
  await gm.goto("/panel");
  await gm.waitForLoadState("networkidle");
  await gm.getByRole("button", { name: "Cuenta", exact: true }).click();
  await gm.getByRole("button", { name: "Cerrar sesión" }).click();
  await gm.waitForURL((to) => to.pathname === "/");
  expect(await keys()).toEqual([]);
  await gm.context().close();
});
