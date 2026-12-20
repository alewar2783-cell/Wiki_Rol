import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  canvas,
  createMap,
  createPageFromList,
  editPanel,
  openContext,
  person,
  placePin,
  playAs,
  playAsLyra,
  playLosLobos,
  region,
  removeMap,
  shown,
  startEditing,
  stopEditing,
  tree,
  watchLeaks,
} from "./helpers";

// La niebla de guerra de la F9b de punta a punta, con los usuarios del seed: el GM crea un mapa con dos pines, lo revela a
// Los Lobos, activa la niebla y la pinta con el ratón; Ana (Lyra, Los Lobos) la ve opaca, sin los pines que caen bajo
// ella, y la sigue en directo sin recargar. Cada prueba crea su mapa (y su página) con un nombre único y lo borra al
// terminar; la niebla sembrada de Arena (mapa del seed) no se toca: solo se lee.
const GM = "gm@wiki.local";
const ID = (suffix: string) => `e1d00000-0000-4000-8000-000000000${suffix}`;

// Del seed: el mapa visible lleva la niebla de la partida Arena (Bruno), cuya máscara empieza con el base64 de
// «CANARIO-niebla-de-Arena» + un byte 0 (ver supabase/seed.sql). Ana, de Los Lobos, no debe recibir ni rastro.
const SEED_MAP = "Mapa de Eldoria";
const SEED_MAP_URL = `/w/eldoria/mapas/${ID("e93")}`;
const CANARY_MASK = Buffer.from("CANARIO-niebla-de-Arena\0").toString("base64"); // 32 caracteres, sin «=»
const CANARY_MARKERS = [CANARY_MASK.slice(0, 28), "CANARIO-niebla"];

const ANA = "ana@wiki.local";
const BRUNO = "bruno@wiki.local";

// --- Piezas de la pantalla --------------------------------------------------------------------------------

/** La imagen de la niebla (una capa de Leaflet con la máscara pintada); sin niebla no existe. */
const fogLayer = (page: Page | Locator, mapName: string) =>
  region(page, mapName).locator("img.wiki-fog-image");
const pinLabel = (page: Page | Locator, mapName: string, label: string) =>
  region(page, mapName).locator(".wiki-map-pin__label", { hasText: label });
const fogPanel = (page: Page) =>
  page.getByRole("region", { name: "Herramientas de la niebla", exact: true });
const fogButton = (page: Page) => page.getByRole("button", { name: "Niebla", exact: true });
const panelButton = (page: Page, name: string) =>
  fogPanel(page).getByRole("button", { name, exact: true });

const setMarker = (page: Page) =>
  page.evaluate(() => {
    (window as Window & { __marker?: number }).__marker = 1;
  });
const readMarker = (page: Page) =>
  page.evaluate(() => (window as Window & { __marker?: number }).__marker);

/** Revela lo que contiene `scope` (un mapa o un pin) a la partida «Los Lobos». */
async function revealToLosLobos(scope: Locator) {
  await scope.getByRole("radio", { name: "Revelar a…" }).check();
  await scope
    .getByRole("checkbox", { name: "Los Lobos (La guerra del norte)", exact: true })
    .check();
}

/** El punto de la pantalla que está en la fracción (`fx`, `fy`) de la imagen base del mapa. */
async function imagePoint(page: Page, mapName: string, fx: number, fy: number) {
  const image = canvas(page, mapName).locator("img.leaflet-image-layer:not(.wiki-fog-image)");
  const box = (await image.first().boundingBox())!;
  return { x: box.x + box.width * fx, y: box.y + box.height * fy };
}

/**
 * El GM crea un mapa con dos pines —uno en cada lado, a 1/4 y a 3/4 del ancho— y se los revela, junto con el mapa, a
 * Los Lobos. Se queda en la pantalla del mapa, fuera del modo edición. Devuelve la dirección del mapa.
 */
async function mapForLosLobos(gm: Page, name: string, pins: { label: string; fx: number }[]) {
  // (con la lista, el panel de edición y los dados a la vez, a 1280 px el mapa queda angosto)
  await gm.setViewportSize({ width: 1800, height: 900 });
  await playLosLobos(gm);
  const mapId = await createMap(gm, name);
  await startEditing(gm);
  const panel = editPanel(gm);
  // El modo edición encoge el contenedor del mapa y Leaflet recentra la imagen en el siguiente fotograma
  // (ResizeObserver → invalidateSize): se espera a que la geometría se asiente antes de medir `imagePoint`.
  await expect(panel).toBeVisible();
  await gm.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  for (const { label, fx } of pins) {
    const at = await imagePoint(gm, name, fx, 0.5);
    const box = (await canvas(gm, name).boundingBox())!;
    await placePin(
      gm,
      name,
      at.x - (box.x + box.width / 2),
      at.y - (box.y + box.height / 2),
      label,
    );
    await revealToLosLobos(panel);
  }
  await panel.getByRole("tab", { name: "Ajustes" }).click();
  await revealToLosLobos(panel);
  // (se espera a que lo último llegue al servidor: Ana lo pide enseguida)
  await gm.waitForLoadState("networkidle");
  await stopEditing(gm);
  return `/w/eldoria/mapas/${mapId}`;
}

/** El GM entra en el modo «Niebla» y la activa para su partida en curso. */
async function enableFog(gm: Page, name: string) {
  await fogButton(gm).click();
  await expect(fogPanel(gm)).toBeVisible();
  await panelButton(gm, "Activar niebla").click();
  await expect(fogPanel(gm).getByText(/Niebla activada para/)).toBeVisible();
  await expect(fogLayer(gm, name)).toHaveCount(1);
}

/** Un trazo con el ratón sobre el mapa, de una fracción de la imagen a otra (con la herramienta que esté elegida). */
async function stroke(gm: Page, name: string, from: [number, number], to: [number, number]) {
  const start = await imagePoint(gm, name, ...from);
  const end = await imagePoint(gm, name, ...to);
  await gm.mouse.move(start.x, start.y);
  await gm.mouse.down();
  await gm.mouse.move(end.x, end.y, { steps: 8 });
  await gm.mouse.up();
}

/** Revela (con el pincel) la zona de un pin: un trazo corto que lo cruza por el centro. */
async function revealAround(gm: Page, name: string, fx: number) {
  await expect(panelButton(gm, "Pincel para revelar")).toHaveAttribute("aria-pressed", "true");
  await stroke(gm, name, [fx - 0.03, 0.5], [fx + 0.03, 0.5]);
}

/** «Ver como jugador» del GM: la niebla opaca y sin los pines que caen bajo ella. */
async function viewAsPlayer(gm: Page, on: boolean) {
  const toggle = panelButton(gm, "Ver como jugador");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", String(on));
}

/**
 * Ana abre el mapa. Registra los avisos de tiempo real que recibe su navegador: los canales de la niebla (uno por
 * suscripción) que el servidor confirma, para no pedirle al GM un cambio antes de que Ana esté escuchando.
 */
function watchFogChannels(page: Page) {
  const joined = new Set<string>();
  let sockets = 0;
  page.on("websocket", (socket) => {
    const id = sockets++; // (cada carga completa abre un socket nuevo y los canales vuelven a numerarse desde cero)
    socket.on("framereceived", ({ payload }) => {
      const text = String(payload);
      const topic = /realtime:(fog:[0-9a-f-]+:\d+)/.exec(text)?.[1];
      if (topic && (text.includes("postgres_changes") || text.includes("Subscribed to PostgreSQL")))
        joined.add(`${id}:${topic}`);
    });
  });
  return {
    mark: () => joined.size,
    /**
     * Espera a que se confirme un canal nuevo desde `mark`. Si no se llega a ver (otra forma de mensaje), la prueba
     * sigue: lo que cuenta es lo que Ana vea después.
     */
    async joinedAfter(mark: number) {
      await expect
        .poll(() => joined.size, { timeout: 15_000 })
        .toBeGreaterThan(mark)
        .catch(() => undefined);
    },
  };
}

/** Lo guardado en el servidor, visto con una carga nueva: cuántas veces sale cada pin en el mapa de Ana. */
async function savedPins(ana: Page, name: string, labels: string[]) {
  await ana.reload();
  // (la niebla y los pines se dibujan juntos: con la capa ya puesta, los pines que faltan están ocultos de verdad)
  await fogLayer(ana, name)
    .waitFor({ state: "attached", timeout: 10_000 })
    .catch(() => undefined);
  return Promise.all(labels.map((label) => pinLabel(ana, name, label).count()));
}

/** Manda la página a la papelera (nada queda en el árbol de la base local). */
async function trashPage(gm: Page, url: string) {
  await gm.goto(url);
  await gm.getByRole("button", { name: "Mandar a la papelera" }).click();
  await expect(gm).not.toHaveURL(url);
}

/** Ana juega a Lyra y abre el mapa. */
async function anaOpens(ana: Page, url: string, name: string) {
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(url);
  await expect(region(ana, name)).toBeVisible();
}

/** Ana recarga el mapa y espera a que su navegador esté escuchando los avisos de la niebla. */
async function anaListens(ana: Page, name: string, fog: ReturnType<typeof watchFogChannels>) {
  const mark = fog.mark();
  await ana.reload();
  await expect(region(ana, name)).toBeVisible();
  await fog.joinedAfter(mark);
}

// --- Pruebas ------------------------------------------------------------------------------------------------

test("Niebla: el GM la activa y la pinta, Ana la ve y la sigue en directo, y el GM la desactiva", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const run = Date.now().toString(36);
  const name = `Niebla en vivo ${run}`;
  const hidden = `Torre oculta ${run}`; // a 1/4 del ancho: la niebla la tapa
  const clear = `Torre clara ${run}`; // a 3/4: el GM revela su zona
  const gm = await person(browser, GM);
  const mapUrl = await mapForLosLobos(gm, name, [
    { label: hidden, fx: 0.25 },
    { label: clear, fx: 0.75 },
  ]);

  // (a) Activar y revelar: la niebla nace opaca sobre todo el mapa; el GM la ve translúcida y sigue viendo sus pines
  await enableFog(gm, name);
  await expect(pinLabel(gm, name, hidden)).toBeVisible();
  await expect(pinLabel(gm, name, clear)).toBeVisible();
  await revealAround(gm, name, 0.75);
  // «Ver como jugador»: con la niebla opaca solo queda el pin de la zona revelada
  await viewAsPlayer(gm, true);
  await expect(pinLabel(gm, name, clear)).toBeVisible();
  await expect(pinLabel(gm, name, hidden)).toHaveCount(0);
  await viewAsPlayer(gm, false);
  await expect(pinLabel(gm, name, hidden)).toBeVisible();

  // Ana (Lyra, Los Lobos) ve la capa de niebla y solo el pin de la zona revelada; no tiene herramientas
  const ana = await person(browser, ANA);
  const fog = watchFogChannels(ana);
  await anaOpens(ana, mapUrl, name);
  // (el trazo del GM se guarda 0,4 s después de soltar el ratón: se recarga hasta verlo guardado)
  await expect
    .poll(() => savedPins(ana, name, [hidden, clear]), { timeout: 45_000 })
    .toEqual([0, 1]);
  await anaListens(ana, name, fog);
  await expect(fogLayer(ana, name)).toHaveCount(1);
  await expect(pinLabel(ana, name, clear)).toBeVisible();
  await expect(pinLabel(ana, name, hidden)).toHaveCount(0);
  await expect(fogButton(ana)).toHaveCount(0);
  await ana.waitForLoadState("networkidle");
  await setMarker(ana);

  // (b) Tiempo real: «Revelar todo» y el pin tapado aparece en la pantalla de Ana, sin recargar…
  await panelButton(gm, "Revelar todo").click();
  await expect(pinLabel(ana, name, hidden)).toBeVisible();
  await expect(pinLabel(ana, name, clear)).toBeVisible();
  // …«Ocultar todo» y desaparecen los dos (la capa sigue: la niebla está activa)
  await panelButton(gm, "Ocultar todo").click();
  await expect(pinLabel(ana, name, hidden)).toHaveCount(0);
  await expect(pinLabel(ana, name, clear)).toHaveCount(0);
  await expect(fogLayer(ana, name)).toHaveCount(1);
  expect(await readMarker(ana)).toBe(1);

  // (c) Desactivar (con confirmación): Ana ve el mapa entero, sin la capa, sin recargar
  gm.once("dialog", (dialog) => void dialog.accept());
  await panelButton(gm, "Desactivar niebla").click();
  await expect(panelButton(gm, "Activar niebla")).toBeVisible();
  await expect(fogLayer(gm, name)).toHaveCount(0);
  await expect(pinLabel(ana, name, hidden)).toBeVisible();
  await expect(pinLabel(ana, name, clear)).toBeVisible();
  await expect(fogLayer(ana, name)).toHaveCount(0);
  expect(await readMarker(ana)).toBe(1);

  await removeMap(gm, name);
});

test("Niebla: el bloque «Mapa» de una página muestra la niebla a Ana", async ({ browser }) => {
  test.setTimeout(300_000);
  const run = Date.now().toString(36);
  const name = `Niebla en página ${run}`;
  const title = `Con niebla ${run}`;
  const hidden = `Torre oculta ${run}`;
  const clear = `Torre clara ${run}`;
  const gm = await person(browser, GM);
  const mapUrl = await mapForLosLobos(gm, name, [
    { label: hidden, fx: 0.25 },
    { label: clear, fx: 0.75 },
  ]);
  await enableFog(gm, name);
  await revealAround(gm, name, 0.75);
  // (esperar a que el trazo llegue al servidor antes de que Ana abra la página: se mira con una carga nueva suya)
  const ana = await person(browser, ANA);
  await anaOpens(ana, mapUrl, name);
  await expect
    .poll(() => savedPins(ana, name, [hidden, clear]), { timeout: 45_000 })
    .toEqual([0, 1]);

  // El GM crea una página con un bloque «Mapa» de ese mapa y la revela a Los Lobos
  await gm.goto("/w/eldoria");
  await createPageFromList(gm, title);
  await expect(gm.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  const pageUrl = gm.url();
  await shown(gm).locator("[contenteditable=true]").first().click();
  await gm.keyboard.type("/mapa");
  await gm
    .getByRole("listbox", { name: "Bloques" })
    .getByRole("option", { name: "Mapa", exact: true })
    .click();
  await shown(gm).getByLabel("Elige qué mapa mostrar").selectOption({ label: name });
  await expect(region(shown(gm), name)).toBeVisible();
  await expect(fogLayer(shown(gm), name)).toHaveCount(1);
  await expect(shown(gm).getByText("Autoguardado", { exact: true })).toBeVisible();
  await gm.getByRole("button", { name: "Revelar a la partida en curso (Los Lobos)" }).click();
  await expect(gm.getByText("Ya está revelada a Los Lobos")).toBeVisible();

  // Ana, en la página: el mapa lleva la niebla y solo el pin de la zona revelada
  await ana.goto(pageUrl);
  await expect(region(shown(ana), name)).toBeVisible();
  await expect(fogLayer(shown(ana), name)).toHaveCount(1);
  await expect(pinLabel(shown(ana), name, clear)).toBeVisible();
  await expect(pinLabel(shown(ana), name, hidden)).toHaveCount(0);

  await trashPage(gm, pageUrl);
  await gm.goto(mapUrl);
  await removeMap(gm, name);
});

test("Niebla: deshacer un trazo vuelve a lo guardado antes, también tras recargar", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const run = Date.now().toString(36);
  const name = `Niebla deshacer ${run}`;
  const hidden = `Torre oculta ${run}`;
  const clear = `Torre clara ${run}`;
  const gm = await person(browser, GM);
  const mapUrl = await mapForLosLobos(gm, name, [
    { label: hidden, fx: 0.25 },
    { label: clear, fx: 0.75 },
  ]);
  await enableFog(gm, name);
  const undo = panelButton(gm, "Deshacer");
  await expect(undo).toBeDisabled(); // aún no hay nada que deshacer

  // El trazo se guarda (Ana lo ve con una carga nueva)…
  await revealAround(gm, name, 0.75);
  await expect(undo).toBeEnabled();
  const ana = await person(browser, ANA);
  await anaOpens(ana, mapUrl, name);
  await expect
    .poll(() => savedPins(ana, name, [hidden, clear]), { timeout: 45_000 })
    .toEqual([0, 1]);

  // …y al deshacerlo el servidor vuelve a tenerlo todo oculto
  await undo.click();
  await expect(undo).toBeDisabled();
  await expect
    .poll(() => savedPins(ana, name, [hidden, clear]), { timeout: 45_000 })
    .toEqual([0, 0]);

  // Tras recargar, el GM tampoco encuentra el trazo: con la niebla opaca no sale ningún pin
  await gm.reload();
  await fogButton(gm).click();
  await expect(fogLayer(gm, name)).toHaveCount(1);
  await viewAsPlayer(gm, true);
  await expect(pinLabel(gm, name, clear)).toHaveCount(0);
  await expect(pinLabel(gm, name, hidden)).toHaveCount(0);
  await viewAsPlayer(gm, false);
  await expect(pinLabel(gm, name, clear)).toBeVisible();

  await removeMap(gm, name);
});

test("Niebla (canario): la niebla de Arena nunca llega a Ana, y el GM sin partida en curso solo ve un mensaje", async ({
  browser,
}) => {
  test.setTimeout(240_000);

  // Control: Bruno (Arena) sí recibe su niebla —la capa está y la máscara viaja en la respuesta—: el detector funciona.
  // A un jugador solo le llega la niebla de su partida EN CURSO, y el seed lo deja jugando a Tork (Los Lobos): para
  // el control juega a Kael (Arena) y al terminar vuelve a su estado sembrado, que otras pruebas esperan.
  const bruno = await person(browser, BRUNO);
  const brunoSeen = watchLeaks(bruno, CANARY_MARKERS);
  await bruno.goto("/w/eldoria");
  try {
    await playAs(bruno, "Kael · Arena");
    await bruno.goto(SEED_MAP_URL);
    await expect(region(bruno, SEED_MAP)).toBeVisible();
    await expect(fogLayer(bruno, SEED_MAP)).toHaveCount(1);
    // (los pines del seed caen en celdas reveladas de la máscara sembrada)
    await expect(pinLabel(bruno, SEED_MAP, "Capitana Vesna")).toBeVisible();
    expect((await brunoSeen()).length).toBeGreaterThan(0);
  } finally {
    await bruno.goto("/w/eldoria");
    await playAs(bruno, "Tork · Los Lobos");
  }

  // Ana (Los Lobos) navega por el mapa del seed: sin niebla y sin ni una respuesta ni un HTML con la máscara de Arena
  const ana = await person(browser, ANA);
  const anaSeen = watchLeaks(ana, CANARY_MARKERS);
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto("/w/eldoria/mapas");
  await expect(ana.getByRole("heading", { name: "Mapas", level: 1 })).toBeVisible();
  await ana.goto(SEED_MAP_URL);
  await expect(region(ana, SEED_MAP)).toBeVisible();
  await expect(pinLabel(ana, SEED_MAP, "Capitana Vesna")).toBeVisible();
  await expect(fogLayer(ana, SEED_MAP)).toHaveCount(0);
  const html = await ana.content();
  for (const marker of CANARY_MARKERS) expect(html).not.toContain(marker);
  expect(await anaSeen()).toEqual([]);

  // El GM sin partida en curso: ninguna niebla que editar, solo el mensaje (y ninguna herramienta)
  const gm = await person(browser, GM);
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  await openContext(gm);
  const switcher = gm.getByLabel("Partida en curso", { exact: true });
  try {
    if ((await switcher.inputValue()) !== "") {
      await Promise.all([
        gm.waitForResponse((response) => response.request().method() === "POST"),
        switcher.selectOption({ value: "" }),
      ]);
    }
    await gm.goto(SEED_MAP_URL);
    await expect(region(gm, SEED_MAP)).toBeVisible();
    await fogButton(gm).click();
    await expect(fogPanel(gm).getByText(/No hay una partida en curso/)).toBeVisible();
    await expect(fogPanel(gm).getByRole("button")).toHaveCount(0);
    await expect(fogLayer(gm, SEED_MAP)).toHaveCount(0);
  } finally {
    await playLosLobos(gm);
  }
});

test("Niebla (Activity): al volver a la pantalla del mapa la niebla sigue dibujada y sigue llegando en directo", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const run = Date.now().toString(36);
  const name = `Niebla al volver ${run}`;
  const hidden = `Torre oculta ${run}`;
  const clear = `Torre clara ${run}`;
  const gm = await person(browser, GM);
  const mapUrl = await mapForLosLobos(gm, name, [
    { label: hidden, fx: 0.25 },
    { label: clear, fx: 0.75 },
  ]);
  await enableFog(gm, name);
  await revealAround(gm, name, 0.75);

  // Ana abre el mapa, va a otra página (sin recargar) y vuelve atrás: Next deja la pantalla del mapa oculta y la
  // vuelve a mostrar, y el mapa nace de nuevo
  const ana = await person(browser, ANA);
  const fog = watchFogChannels(ana);
  await anaOpens(ana, mapUrl, name);
  await expect
    .poll(() => savedPins(ana, name, [hidden, clear]), { timeout: 45_000 })
    .toEqual([0, 1]);
  await anaListens(ana, name, fog);
  await expect(fogLayer(ana, name)).toHaveCount(1);
  await expect(pinLabel(ana, name, clear)).toBeVisible();
  await ana.waitForLoadState("networkidle");
  await setMarker(ana);

  await tree(ana).getByRole("link", { name: "Capitana Vesna" }).first().click();
  await expect(ana.getByRole("heading", { name: "Capitana Vesna", level: 1 })).toBeVisible();
  const mark = fog.mark();
  await ana.goBack();
  await expect(region(ana, name)).toBeVisible();

  // La niebla sigue dibujada, con los mismos pines tapados…
  await expect(fogLayer(ana, name)).toHaveCount(1);
  await expect(pinLabel(ana, name, clear)).toBeVisible();
  await expect(pinLabel(ana, name, hidden)).toHaveCount(0);
  // …y el aviso en tiempo real sigue llegando (con una suscripción nueva)
  await fog.joinedAfter(mark);
  await panelButton(gm, "Revelar todo").click();
  await expect(pinLabel(ana, name, hidden)).toBeVisible();
  expect(await readMarker(ana)).toBe(1);

  await removeMap(gm, name);
});
