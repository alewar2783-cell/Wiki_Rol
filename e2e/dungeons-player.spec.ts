import { expect, type Page, type Request, test } from "@playwright/test";
import {
  choosePlaythrough,
  openSection,
  person,
  playAs,
  playAsLyra,
  playLosLobos,
  signIn,
  watchLeaks,
} from "./helpers";

// Mazmorras (etapa 3): la vista de jugador. El GM revela una sala, pinta con el pincel y mueve una ficha; Ana (en OTRO
// navegador, que juega la misma partida) lo ve aparecer SIN recargar, y lo oculto sigue oculto (ni en la pantalla ni en
// ninguna respuesta). También: pantalla completa, y quién ve qué (Bruno con Tork ve lo mismo que Ana; con Kael, nada;
// alguien de afuera, 404). La prueba que cambia cosas crea su propia mazmorra con un nombre único y la borra al terminar;
// juega «Solo de Ana» (una ficha es de UNA participación en toda la partida y Lyra de «Los Lobos» ya tiene la suya en la
// Cripta del seed) y al final deja a Ana y al GM jugando «Los Lobos».
const GM = "gm@wiki.local";
const SEED_DUNGEON = "/w/eldoria/mazmorras/e1d00000-0000-4000-8000-000000000d80";
const CANARY_DUNGEON = "/w/eldoria/mazmorras/e1d00000-0000-4000-8000-000000000d90";
const LYRA_SOLO = "e1d00000-0000-4000-8000-0000000000f2"; // participación de Lyra en «Solo de Ana»

// La mazmorra nueva trae un piso de 20 × 15 casillas
const COLS = 20;

const rooms = (page: Page) => page.locator("[data-room-id]");
const roomById = (page: Page, id: string) => page.locator(`[data-room-id="${id}"]`);
const editToggle = (page: Page) => page.locator("[data-edit-toggle]");
const directToggle = (page: Page) => page.locator("[data-direct-toggle]");
const pickTool = (page: Page, tool: string) => page.locator(`[data-tool="${tool}"]`).click();
const pickDirectTool = (page: Page, tool: string) =>
  page.locator(`[data-direct-tool="${tool}"]`).click();
// El plano de Ana (vista de jugador)
const playerPlan = (page: Page) => page.locator("svg[aria-label^='Plano de']");
const panelRoom = (page: Page, id: string) => page.locator(`[data-panel-room="${id}"]`);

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

async function startEditing(gm: Page) {
  if (!(await editToggle(gm).textContent())?.includes("Listo")) await editToggle(gm).click();
  await expect(gm.locator('[data-tool="room"]')).toBeVisible();
}

async function stopEditing(gm: Page) {
  if ((await editToggle(gm).textContent())?.includes("Listo")) await editToggle(gm).click();
  await expect(gm.locator('[data-tool="room"]')).toHaveCount(0);
}

async function startDirecting(gm: Page) {
  if ((await gm.locator("[data-mode]").getAttribute("data-mode")) !== "direct")
    await directToggle(gm).click();
  await expect(gm.locator('[data-mode="direct"]')).toBeVisible();
  await expect(gm.locator("[data-direct-panel]")).toBeVisible();
}

/** Cuenta los guardados que siguen en vuelo (las acciones del servidor viajan como POST). */
function trackWrites(page: Page) {
  const pending = new Set<Request>();
  page.on("request", (request) => {
    if (request.method() === "POST") pending.add(request);
  });
  page.on("requestfinished", (request) => pending.delete(request));
  page.on("requestfailed", (request) => pending.delete(request));
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) pending.clear();
  });
  return () => expect.poll(() => pending.size, { message: "guardados en vuelo" }).toBe(0);
}

/** Espera a que todo esté guardado: sin el aviso «Guardando…» y nada en vuelo. */
async function idle(page: Page, settled: () => Promise<void>) {
  await expect(page.getByText("Guardando…")).toHaveCount(0);
  await settled();
}

/** El GM juega en la partida que se llama así (la elige en la portada del mundo y recarga). */
async function playPlaythrough(gm: Page, name: string) {
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  if (await choosePlaythrough(gm, name)) await gm.reload();
}

/** El punto de una casilla del plano del GM en la pantalla. */
async function planPoint(page: Page, col: number, row: number) {
  const svg = page.locator("[data-dungeon-canvas] > svg");
  await svg.scrollIntoViewIfNeeded();
  const box = (await svg.boundingBox())!;
  const cell = box.width / COLS;
  return { x: box.x + (col + 0.5) * cell, y: box.y + (row + 0.5) * cell };
}

async function dragOnPlan(page: Page, from: [number, number], to: [number, number]) {
  const a = await planPoint(page, ...from);
  const b = await planPoint(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
}

async function drawRoom(page: Page, from: [number, number], to: [number, number]) {
  const before = await rooms(page).count();
  await dragOnPlan(page, from, to);
  await expect(rooms(page)).toHaveCount(before + 1);
}

/** La casilla donde está dibujada una ficha, según el plano que se mide (el del GM o el de Ana). */
async function tokenCell(page: Page, tokenSelector: string, svgSelector: string) {
  const svg = (await page.locator(svgSelector).first().boundingBox())!;
  const box = await page.locator(tokenSelector).first().boundingBox();
  if (!box) return null;
  const cell = svg.width / COLS;
  return {
    col: Math.floor((box.x + box.width / 2 - svg.x) / cell),
    row: Math.floor((box.y + box.height / 2 - svg.y) / cell),
  };
}

async function dragToken(page: Page, selector: string, to: [number, number]) {
  const target = await planPoint(page, ...to);
  const box = (await page.locator(selector).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 6 });
  await page.mouse.up();
}

/** Muestra u oculta una sala desde su ficha (tocarla con «Mirar» solo la elige). */
async function toggleRoom(gm: Page, id: string) {
  await roomById(gm, id).click({ position: { x: 4, y: 4 } });
  await gm.locator(`[data-room-play="${id}"] [data-room-play-reveal]`).click();
}

/** Borra la mazmorra que tiene abierta (Ajustes → escribir su nombre) y vuelve a la lista. */
async function removeDungeon(gm: Page, name: string) {
  if ((await gm.locator("[data-mode]").getAttribute("data-mode")) === "direct")
    await directToggle(gm).click();
  await startEditing(gm);
  await gm.locator("summary", { hasText: "Ajustes de la mazmorra" }).click();
  await gm.getByLabel("Nombre de la mazmorra para confirmar").fill(name);
  await gm.locator('[data-dungeon-action="delete"]').click();
  await gm.waitForURL(/\/mazmorras$/);
  await gm.reload();
  await expect(gm.getByRole("link", { name: new RegExp(name) })).toHaveCount(0);
}

/**
 * Anota los canales de tiempo real de la mazmorra que el servidor le confirma al navegador, para no pedirle al GM un
 * cambio antes de que Ana esté escuchando (si no se llega a ver, la prueba sigue: cuenta lo que Ana vea después).
 */
function watchDungeonChannel(page: Page) {
  let joined = 0;
  page.on("websocket", (socket) => {
    socket.on("framereceived", ({ payload }) => {
      const text = String(payload);
      if (
        /realtime:dungeon:/.test(text) &&
        (text.includes("postgres_changes") || text.includes("Subscribed to PostgreSQL"))
      )
        joined++;
    });
  });
  return async () => {
    await expect
      .poll(() => joined, { timeout: 15_000 })
      .toBeGreaterThan(0)
      .catch(() => undefined);
  };
}

/** En el editor: elige la sala y le escribe nombre, texto para leer, descripción y notas del GM. */
async function describeRoom(
  gm: Page,
  id: string,
  text: { name: string; readAloud: string; description: string; notes: string },
  settled: () => Promise<void>,
) {
  await roomById(gm, id).click({ position: { x: 4, y: 4 } });
  const fields: [string, string][] = [
    ["name", text.name],
    ["read_aloud", text.readAloud],
    ["description", text.description],
    ["gm_notes", text.notes],
  ];
  for (const [field, value] of fields) {
    const input = gm.locator(`[data-room-field="${field}"]`);
    await input.fill(value);
    await input.blur();
    await expect(input).toHaveValue(value);
    await idle(gm, settled);
  }
}

// --- Pruebas ------------------------------------------------------------------------------------------------

test("Vista de jugador: el GM revela una sala, pinta y mueve una ficha, y Ana lo ve en vivo, sin ver lo oculto; pantalla completa", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const run = Date.now().toString(36);
  const name = `Jugadores e2e ${run}`;
  const text = {
    a: {
      name: `Sala A ${run}`,
      readAloud: `Voz A ${run}`,
      description: `DESC-A-${run}`,
      notes: `NOTAS-A-${run}`,
    },
    b: {
      name: `Sala B ${run}`,
      readAloud: `Voz B ${run}`,
      description: `DESC-B-${run}`,
      notes: `NOTAS-B-${run}`,
    },
  };
  const gm = await person(browser, GM);
  // Plano entero a la vista: en una pantalla baja la cápsula tapa las últimas filas hasta que se desplaza
  await gm.setViewportSize({ width: 1280, height: 1000 });
  const ana = await person(browser, "ana@wiki.local");
  const settled = trackWrites(gm);
  // Lo que Ana no recibe NUNCA (ni en la pantalla ni en una respuesta): descripciones y notas del GM de las dos salas
  const neverLeaks = watchLeaks(ana, [
    text.a.description,
    text.a.notes,
    text.b.description,
    text.b.notes,
  ]);
  // Y lo de la sala B mientras siga oculta (después de revelarla es legítimo que le llegue)
  const hiddenB = watchLeaks(ana, [text.b.name, text.b.readAloud]);
  const anaLeaves = watchDungeonChannel(ana);
  try {
    // El GM prepara una mazmorra con dos salas pegadas (A: columnas 2–5, B: 6–9; filas 2–5), cada una con su texto
    const url = await createDungeon(gm, name);
    await startEditing(gm);
    await pickTool(gm, "room");
    await drawRoom(gm, [2, 2], [5, 5]);
    await drawRoom(gm, [6, 2], [9, 5]);
    // (las salas se reconocen por su posición en el plano)
    const byLeft = await rooms(gm).evaluateAll((nodes) =>
      nodes
        .map((node) => ({
          id: node.getAttribute("data-room-id") ?? "",
          left: node.getBoundingClientRect().left,
        }))
        .sort((a, b) => a.left - b.left)
        .map((one) => one.id),
    );
    const [roomA, roomB] = [byLeft[0]!, byLeft[1]!];
    await pickTool(gm, "select");
    await describeRoom(gm, roomA, text.a, settled);
    await describeRoom(gm, roomB, text.b, settled);
    await stopEditing(gm);
    await playPlaythrough(gm, "Solo de Ana");
    await gm.goto(url);
    await expect(gm.getByRole("heading", { name, level: 1 })).toBeVisible();
    await startDirecting(gm);

    // Ana juega «Solo de Ana»: mientras no haya nada revelado, la mazmorra ni existe para ella
    await ana.goto("/w/eldoria");
    await playAs(ana, "Lyra · Solo de Ana");
    await ana.goto(url);
    await expect(ana.getByText("Página no encontrada")).toBeVisible();

    // El GM revela la sala A: ya hay algo que ver
    await toggleRoom(gm, roomA);
    await expect(roomById(gm, roomA)).toHaveAttribute("data-room-revealed", "true");
    await idle(gm, settled);

    // Ana abre la mazmorra: ve la sala A con su texto para leer, y nada de B ni de lo que el GM escribió para sí
    await ana.goto(url);
    await expect(ana.getByRole("heading", { name, level: 1 })).toBeVisible();
    await expect(roomById(ana, roomA)).toHaveCount(1);
    await expect(panelRoom(ana, roomA)).toContainText(text.a.name);
    await expect(panelRoom(ana, roomA)).toContainText(text.a.readAloud);
    await expect(roomById(ana, roomB)).toHaveCount(0);
    await expect(panelRoom(ana, roomB)).toHaveCount(0);
    await expect(
      ana.locator("[data-direct-panel], [data-edit-toggle], [data-fog-layer]"),
    ).toHaveCount(0);
    await anaLeaves();
    // (una marca en la página: si algo de lo que sigue recarga el documento, se pierde y la prueba lo nota)
    await ana.evaluate(() => {
      (window as unknown as { __sinRecargar: boolean }).__sinRecargar = true;
    });
    expect(await hiddenB()).toEqual([]);

    // El GM revela la sala B: aparece en la pantalla de Ana sin recargar
    await toggleRoom(gm, roomB);
    await expect(roomById(gm, roomB)).toHaveAttribute("data-room-revealed", "true");
    await expect(roomById(ana, roomB)).toHaveCount(1);
    await expect(panelRoom(ana, roomB)).toContainText(text.b.name);
    await expect(panelRoom(ana, roomB)).toContainText(text.b.readAloud);
    await idle(gm, settled);

    // …y si la vuelve a ocultar, desaparece (con su nombre y su texto)
    await toggleRoom(gm, roomB);
    await expect(roomById(gm, roomB)).toHaveAttribute("data-room-revealed", "false");
    await expect(roomById(ana, roomB)).toHaveCount(0);
    await expect(ana.getByText(text.b.name)).toHaveCount(0);
    await expect(ana.getByText(text.b.readAloud)).toHaveCount(0);
    await idle(gm, settled);

    // El pincel «Mostrar» sobre casillas sueltas (12–15, 9): se ven como suelo, sin sala ni nombre
    await pickDirectTool(gm, "paint");
    await dragOnPlan(gm, [12, 9], [15, 9]);
    await expect(ana.locator('[data-visible-run="12,9,4"]')).toHaveCount(1);
    await expect(rooms(ana)).toHaveCount(1); // solo la sala A
    await idle(gm, settled);

    // Fichas: el GM pone a Lyra (en la primera sala: A o B) y la lleva a la sala A; Ana la ve moverse
    await pickDirectTool(gm, "players");
    await gm.locator(`[data-token-put="${LYRA_SOLO}"]`).click();
    await expect(gm.locator(`[data-token-participation="${LYRA_SOLO}"]`)).toHaveCount(1);
    await idle(gm, settled);
    const lyraSel = `[data-token-participation="${LYRA_SOLO}"]`;
    const gmSvg = "[data-dungeon-canvas] > svg";
    const anaToken = '[data-token][aria-label*="Lyra"]';
    // (con la sala B oculta, la ficha solo se ve si quedó en la sala A; se la lleva ahí para que no dependa del orden)
    await dragToken(gm, lyraSel, [3, 3]);
    await expect.poll(() => tokenCell(gm, lyraSel, gmSvg)).toEqual({ col: 3, row: 3 });
    await expect(ana.locator(anaToken)).toHaveCount(1);
    await expect
      .poll(() => tokenCell(ana, anaToken, "svg[aria-label^='Plano de']"))
      .toEqual({ col: 3, row: 3 });
    await idle(gm, settled);
    await dragToken(gm, lyraSel, [4, 4]);
    await expect
      .poll(() => tokenCell(ana, anaToken, "svg[aria-label^='Plano de']"))
      .toEqual({ col: 4, row: 4 });
    await idle(gm, settled);
    // Sobre una casilla que Ana no ve (fuera de las salas reveladas y de lo pintado), la ficha desaparece de su plano
    await dragToken(gm, lyraSel, [17, 12]);
    await expect.poll(() => tokenCell(gm, lyraSel, gmSvg)).toEqual({ col: 17, row: 12 });
    await expect(ana.locator(anaToken)).toHaveCount(0);
    await idle(gm, settled);
    // Sobre lo pintado vuelve a verse
    await dragToken(gm, lyraSel, [13, 9]);
    await expect
      .poll(() => tokenCell(ana, anaToken, "svg[aria-label^='Plano de']"))
      .toEqual({ col: 13, row: 9 });
    await idle(gm, settled);

    // El grupo baja a un piso nuevo: la pantalla de Ana lo sigue sola
    await pickDirectTool(gm, "look");
    await roomById(gm, roomA).click({ position: { x: 4, y: 4 } });
    await gm.locator("[data-room-play-party]").click();
    await expect(gm.locator("[data-room-play-party]")).toHaveText("El grupo está acá");
    await idle(gm, settled);
    await directToggle(gm).click();
    await startEditing(gm);
    await gm.locator('[data-floor-action="add"]').click();
    await gm.waitForURL(/[?&]piso=/);
    await expect(rooms(gm)).toHaveCount(0);
    await pickTool(gm, "room");
    await drawRoom(gm, [2, 2], [5, 5]);
    await idle(gm, settled);
    await stopEditing(gm);
    await startDirecting(gm);
    await expect(playerPlan(ana)).toHaveAttribute("aria-label", /Piso 1$/);
    const cellar = (await rooms(gm).first().getAttribute("data-room-id"))!;
    await roomById(gm, cellar).click({ position: { x: 4, y: 4 } });
    await gm.locator("[data-room-play-party]").click();
    await expect(playerPlan(ana)).toHaveAttribute("aria-label", /Piso 2$/);
    await expect(roomById(ana, cellar)).toHaveCount(1);
    await idle(gm, settled);
    // …pero si Ana elige otro piso, los cambios del GM que no mueven al grupo no la sacan de ahí
    await ana.getByRole("button", { name: "Piso 1", exact: true }).click();
    await expect(playerPlan(ana)).toHaveAttribute("aria-label", /Piso 1$/);
    const reread = ana.waitForResponse((response) => response.request().method() === "POST");
    await pickDirectTool(gm, "paint");
    await dragOnPlan(gm, [12, 9], [15, 9]);
    await idle(gm, settled);
    await reread;
    await expect(playerPlan(ana)).toHaveAttribute("aria-label", /Piso 1$/);

    // Todo esto pasó sin recargar la página de Ana
    expect(
      await ana.evaluate(() => (window as unknown as { __sinRecargar?: boolean }).__sinRecargar),
    ).toBe(true);

    // Pantalla completa: el botón existe; si el navegador de prueba la deja, el contenedor llena la pantalla y el plano
    // crece (sin los menús del sitio); si no, al menos el botón está
    const fullscreenButton = ana.getByRole("button", { name: "Pantalla completa", exact: true });
    await expect(fullscreenButton).toBeVisible();
    const before = (await playerPlan(ana).boundingBox())!;
    await fullscreenButton.click();
    const entered = await expect
      .poll(() => ana.evaluate(() => document.fullscreenElement !== null), { timeout: 5_000 })
      .toBe(true)
      .then(() => true)
      .catch(() => false);
    if (entered) {
      const container = ana.locator('[data-fullscreen="true"]');
      await expect(container).toHaveCount(1);
      const viewport = ana.viewportSize()!;
      const box = (await container.boundingBox())!;
      expect(Math.round(box.width)).toBe(viewport.width);
      expect(Math.round(box.height)).toBe(viewport.height);
      await expect
        .poll(async () => (await playerPlan(ana).boundingBox())!.width, { timeout: 10_000 })
        .toBeGreaterThan(before.width);
      // (el panel va al costado y compacto; lo revelado sigue a la vista)
      await expect(panelRoom(ana, roomA)).toBeVisible();
      await ana.getByRole("button", { name: "Salir de pantalla completa" }).click();
      await expect.poll(() => ana.evaluate(() => document.fullscreenElement !== null)).toBe(false);
      await expect(ana.locator('[data-fullscreen="true"]')).toHaveCount(0);
    } else {
      test.info().annotations.push({
        type: "pantalla completa",
        description:
          "el navegador de prueba no entró en pantalla completa: solo se comprobó el botón",
      });
    }

    // Nada de lo escondido le llegó a Ana en toda la prueba
    expect(await neverLeaks()).toEqual([]);

    // Se limpia: el GM borra la mazmorra (con ella, sus fichas y su estado)
    await gm.goto(url);
    await removeDungeon(gm, name);
  } finally {
    // (las demás pruebas juegan «Los Lobos»: la partida en curso del GM y el personaje activo de Ana quedan ahí)
    await playLosLobos(gm);
    await ana.goto("/w/eldoria");
    await playAsLyra(ana);
  }
});

test("Vista de jugador: Bruno con Tork ve lo mismo que Ana, con Kael (otra partida) nada, y alguien de afuera no existe", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const bruno = await person(browser, "bruno@wiki.local");
  const leaked = watchLeaks(bruno, ["CANARIO-mazmorra"]);
  try {
    // Tork juega «Los Lobos»: la Cripta, recortada a lo revelado (con su panel), y la del canario no existe
    await bruno.goto("/w/eldoria");
    await playAs(bruno, "Tork · Los Lobos");
    await bruno.goto("/w/eldoria");
    // (el grupo, dentro de Mundo, sale solo porque su partida ya tiene algo revelado)
    const list = bruno.getByRole("complementary", { name: "Navegación" });
    await bruno.waitForLoadState("networkidle");
    await openSection(bruno, "Mundo");
    await expect(list.getByRole("link", { name: /^Cripta de prueba/ })).toBeVisible();
    await expect(list.locator('a[href*="/mazmorras/"]')).toHaveCount(1);
    await bruno.goto(SEED_DUNGEON);
    await expect(bruno.getByRole("heading", { name: "Cripta de prueba", level: 1 })).toBeVisible();
    await expect(rooms(bruno)).toHaveCount(2);
    await expect(panelRoom(bruno, "e1d00000-0000-4000-8000-000000000d83")).toContainText("Entrada");
    await bruno.goto(CANARY_DUNGEON);
    await expect(bruno.getByText("Página no encontrada")).toBeVisible();

    // Kael juega «Arena», donde el GM no reveló nada: sin «Mazmorras» en el menú, lista vacía y 404 en cada mazmorra
    await bruno.goto("/w/eldoria");
    await playAs(bruno, "Kael · Arena");
    await bruno.goto("/w/eldoria");
    await expect(bruno.getByRole("heading", { name: "Eldoria", level: 1 })).toBeVisible();
    await bruno.waitForLoadState("networkidle");
    await openSection(bruno, "Mundo");
    // (primero algo que sí está, para que los «no» signifiquen algo)
    await expect(list.getByRole("link", { name: "Mapas", exact: true })).toBeVisible();
    await expect(list.locator('a[href*="/mazmorras"]')).toHaveCount(0);
    await expect(list.getByText("Mazmorras", { exact: true })).toHaveCount(0);
    await expect(
      bruno
        .getByRole("navigation", { name: "Apartados" })
        .getByRole("button", { name: "Mazmorras", exact: true }),
    ).toHaveCount(0);
    await bruno.goto("/w/eldoria/mazmorras");
    await expect(bruno.getByText("Todavía no hay mazmorras para explorar")).toBeVisible();
    await expect(bruno.locator('a[href*="/mazmorras/"]')).toHaveCount(0);
    for (const path of [SEED_DUNGEON, CANARY_DUNGEON]) {
      await bruno.goto(path);
      await expect(bruno.getByText("Página no encontrada"), path).toBeVisible();
      await expect(playerPlan(bruno), path).toHaveCount(0);
      expect(await bruno.content(), path).not.toContain("CANARIO-mazmorra");
    }
    expect(await leaked()).toEqual([]);
  } finally {
    // (el canario y otras pruebas esperan a Bruno jugando a Tork)
    await bruno.goto("/w/eldoria");
    await playAs(bruno, "Tork · Los Lobos");
  }

  // Alguien que no es del mundo (no tiene ni la lista ni nada): 404 en todo
  const intruso = await (await browser.newContext()).newPage();
  await signIn(intruso, "intruso@wiki.local");
  for (const path of ["/w/eldoria/mazmorras", SEED_DUNGEON, CANARY_DUNGEON]) {
    await intruso.goto(path);
    await expect(intruso.getByText("Página no encontrada"), path).toBeVisible();
    expect(await intruso.content(), path).not.toContain("Cripta de prueba");
  }
});
