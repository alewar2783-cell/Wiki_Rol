import { expect, type Page, type Request, test } from "@playwright/test";
import { choosePlaythrough, person, playAsLyra, playLosLobos, watchLeaks } from "./helpers";

// Mazmorras (etapa 2b): el GM dirige con el pincel de niebla (Mostrar / Tapar, también sobre una sala revelada) y con las
// fichas de jugadores (poner, arrastrar con y sin «Revelar al entrar», «Poner a todos», quitar). Todo queda guardado por
// partida («Los Lobos»). Ana (que juega esa misma partida) ve el resultado en la vista de jugadores (etapa 3).
// Las pruebas que cambian cosas crean su propia mazmorra con un nombre único y la borran al terminar; la que solo mira
// usa el estado de ejemplo del seed («Cripta de prueba» y la del canario) y no lo toca.
const GM = "gm@wiki.local";
const SEED_DUNGEON = "/w/eldoria/mazmorras/e1d00000-0000-4000-8000-000000000d80";
const CANARY_DUNGEON = "/w/eldoria/mazmorras/e1d00000-0000-4000-8000-000000000d90";
const SARCOFAGOS = "e1d00000-0000-4000-8000-000000000d85";
const LYRA = "e1d00000-0000-4000-8000-0000000000f1"; // participación de Lyra en «Los Lobos» (con ficha en la Cripta del seed)
const TORK = "e1d00000-0000-4000-8000-0000000000f3"; // participación de Tork en «Los Lobos» (con ficha en la Cripta del seed)
// Una ficha es de UNA participación en TODA la partida: como el seed ya tiene a Lyra y a Tork de «Los Lobos» en la Cripta, la
// prueba que pone y mueve fichas en una mazmorra nueva juega «Solo de Ana» (Lyra, participación …f2), que no tiene ninguna.
const LYRA_SOLO = "e1d00000-0000-4000-8000-0000000000f2";

// La mazmorra nueva trae un piso de 20 × 15 casillas; la planta baja de «Cripta de prueba», de 20 × 14
const COLS = 20;
const ROWS = 15;
const SEED_ROWS = 14;

const rooms = (page: Page) => page.locator("[data-room-id]");
const roomById = (page: Page, id: string) => page.locator(`[data-room-id="${id}"]`);
const editToggle = (page: Page) => page.locator("[data-edit-toggle]");
const directToggle = (page: Page) => page.locator("[data-direct-toggle]");
const counts = (page: Page) => page.locator("[data-direct-counts]");
const pickTool = (page: Page, tool: string) => page.locator(`[data-tool="${tool}"]`).click();
const pickDirectTool = (page: Page, tool: string) =>
  page.locator(`[data-direct-tool="${tool}"]`).click();
const brush = (page: Page, mode?: "show" | "hide") =>
  page.locator(mode ? `[data-fog-brush="${mode}"]` : "[data-fog-brush]");
const tokenOf = (page: Page, participationId: string) =>
  page.locator(`[data-token][data-token-participation="${participationId}"]`);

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

/** Entra al modo Dirigir y espera a su panel (con partida en curso). */
async function startDirecting(gm: Page) {
  if ((await gm.locator("[data-mode]").getAttribute("data-mode")) !== "direct")
    await directToggle(gm).click();
  await expect(gm.locator('[data-mode="direct"]')).toBeVisible();
  await expect(gm.locator("[data-direct-panel]")).toBeVisible();
}

/**
 * Cuenta los guardados (las acciones del servidor viajan como POST) que siguen en vuelo. `settled()` espera a que no quede
 * ninguno: recargar con uno en vuelo lo cortaría. (`waitForLoadState("networkidle")` no sirve: una vez alcanzado, vuelve enseguida.)
 */
function trackWrites(page: Page) {
  const pending = new Set<Request>();
  page.on("request", (request) => {
    if (request.method() === "POST") pending.add(request);
  });
  page.on("requestfinished", (request) => pending.delete(request));
  page.on("requestfailed", (request) => pending.delete(request));
  // (una navegación o una recarga corta lo que estaba en vuelo sin avisar: no queda nada que esperar)
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) pending.clear();
  });
  return () => expect.poll(() => pending.size, { message: "guardados en vuelo" }).toBe(0);
}

/**
 * Espera a que todo esté guardado: nada en vuelo y sin el aviso «Guardando…» de la barra (que sigue mientras el pincel
 * o una ficha tienen algo en cola, aunque todavía no haya salido la petición).
 */
async function idle(page: Page, settled: () => Promise<void>) {
  await expect(page.getByText("Guardando…")).toHaveCount(0);
  await settled();
}

/** El GM juega en la partida que se llama así (la elige en la portada del mundo y recarga). */
async function playPlaythrough(gm: Page, name: string) {
  await gm.goto("/w/eldoria");
  // (con la página ya lista: elegir antes de tiempo no llega a guardarse)
  await gm.waitForLoadState("networkidle");
  if (await choosePlaythrough(gm, name)) await gm.reload();
}

/** El punto de una casilla del plano en la pantalla (`fx`, `fy` = dónde dentro de la casilla: 0.5 es el centro). */
async function planPoint(page: Page, col: number, row: number, fx = 0.5, fy = 0.5, cols = COLS) {
  const svg = page.locator("[data-dungeon-canvas] > svg");
  await svg.scrollIntoViewIfNeeded();
  const box = (await svg.boundingBox())!;
  const cell = box.width / cols; // el zoom (por defecto 28 px por casilla) sale del propio plano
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
async function tapPlan(page: Page, col: number, row: number) {
  const point = await planPoint(page, col, row);
  await page.mouse.click(point.x, point.y);
}

/** La casilla donde está dibujada una ficha (por el centro de su círculo; el apilado la corre menos de media casilla). */
async function tokenCell(page: Page, selector: string, cols = COLS) {
  const svg = (await page.locator("[data-dungeon-canvas] > svg").boundingBox())!;
  const box = await page.locator(selector).boundingBox();
  if (!box) return null;
  const cell = svg.width / cols;
  return {
    col: Math.floor((box.x + box.width / 2 - svg.x) / cell),
    row: Math.floor((box.y + box.height / 2 - svg.y) / cell),
  };
}

/** Arrastra una ficha a una casilla (el destino se mide primero: medirlo desplaza la pantalla hasta el plano). */
async function dragToken(page: Page, selector: string, to: [number, number]) {
  const target = await planPoint(page, ...to);
  const box = (await page.locator(selector).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 6 });
  await page.mouse.up();
}

/**
 * Cuántas casillas del piso ven los jugadores según el plano del GM: las que NO llevan rayado (`data-fog-hidden` es una
 * tira «columna,fila,largo»; lo que no está en ninguna tira es visible).
 */
async function visibleCells(page: Page, cols = COLS, rows = ROWS) {
  const hidden = await page
    .locator("[data-fog-hidden]")
    .evaluateAll((nodes) =>
      nodes.reduce(
        (sum, node) => sum + Number((node.getAttribute("data-fog-hidden") ?? "").split(",")[2]),
        0,
      ),
    );
  return cols * rows - hidden;
}

/** Con la herramienta Sala dibuja una sala de la casilla `from` a la `to` y espera a que aparezca. */
async function drawRoom(page: Page, from: [number, number], to: [number, number]) {
  const before = await rooms(page).count();
  await dragOnPlan(page, from, to);
  await expect(rooms(page)).toHaveCount(before + 1);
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

/** Una mazmorra nueva con dos salas pegadas (A: columnas 2–5, B: 6–9, filas 2–5); el GM juega la partida `playthrough`. */
async function dungeonToDirect(gm: Page, name: string, playthrough: string) {
  const url = await createDungeon(gm, name);
  await startEditing(gm);
  await pickTool(gm, "room");
  await drawRoom(gm, [2, 2], [5, 5]);
  await drawRoom(gm, [6, 2], [9, 5]);
  await stopEditing(gm);
  // (en una base limpia puede no haber partida en curso; después de elegirla se vuelve a la mazmorra)
  await playPlaythrough(gm, playthrough);
  await gm.goto(url);
  await expect(gm.getByRole("heading", { name, level: 1 })).toBeVisible();
  // (las salas se reconocen por su posición en el plano, no por el orden en el DOM)
  const byLeft = await rooms(gm).evaluateAll((nodes) =>
    nodes
      .map((node) => ({
        id: node.getAttribute("data-room-id") ?? "",
        left: node.getBoundingClientRect().left,
      }))
      .sort((a, b) => a.left - b.left)
      .map((one) => one.id),
  );
  return { url, roomA: byLeft[0]!, roomB: byLeft[1]! };
}

// --- Pruebas ------------------------------------------------------------------------------------------------

test("Pincel: el GM muestra y tapa zonas (también sobre una sala revelada), deshace, borra el pincel y «Ocultar piso» lo borra", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const name = `Pincel e2e ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  // Plano entero a la vista: en una pantalla baja la cápsula tapa las últimas filas hasta que se desplaza
  await gm.setViewportSize({ width: 1280, height: 1000 });
  const settled = trackWrites(gm);
  // «Borrar pincel» pregunta con un diálogo del navegador: se contesta según `accept`
  const dialogs: string[] = [];
  let accept = true;
  gm.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void (accept ? dialog.accept() : dialog.dismiss());
  });
  const { roomA } = await dungeonToDirect(gm, name, "Los Lobos");
  const error = gm.locator("[data-dungeon-error]");

  // Dirigir: nada revelado y nada pintado, así que los jugadores no verían ninguna casilla
  await startDirecting(gm);
  await expect(gm.locator("[data-fog-layer]")).toHaveCount(1);
  await expect(brush(gm)).toHaveCount(0);
  await expect.poll(() => visibleCells(gm)).toBe(0);
  await expect(gm.locator("[data-paint-toolbar]")).toHaveCount(0);

  // El Pincel abre su fila: Mostrar, tamaño 1 y pincel redondo-cuadrado; sin nada que deshacer ni borrar
  await pickDirectTool(gm, "paint");
  await expect(gm.locator("[data-paint-toolbar]")).toBeVisible();
  await expect(gm.locator('[data-paint-mode="show"]')).toHaveAttribute("aria-pressed", "true");
  await expect(gm.locator('[data-paint-size="1"]')).toHaveAttribute("aria-pressed", "true");
  await expect(gm.locator('[data-paint-shape="brush"]')).toHaveAttribute("aria-pressed", "true");
  await expect(gm.locator("[data-paint-undo]")).toBeDisabled();
  await expect(gm.locator("[data-paint-clear]")).toBeDisabled();

  // Mostrar: un arrastre de cuatro casillas (fuera de las salas) las deja a la vista de los jugadores
  await dragOnPlan(gm, [12, 9], [15, 9]);
  await expect.poll(() => visibleCells(gm)).toBe(4);
  await expect(brush(gm, "show")).toHaveCount(1);
  await expect(brush(gm, "hide")).toHaveCount(0);
  await idle(gm, settled);

  // Tamaño 3: un toque pinta un cuadrado de 3 × 3 centrado en la casilla
  await gm.locator('[data-paint-size="3"]').click();
  await tapPlan(gm, 17, 12);
  await expect.poll(() => visibleCells(gm)).toBe(13);
  await idle(gm, settled);

  // Rectángulo: de la esquina (0,12) a la (2,14), 3 × 3 casillas (con el rectángulo el tamaño no cuenta)
  await gm.locator('[data-paint-shape="rect"]').click();
  await expect(gm.locator('[data-paint-size="1"]')).toBeDisabled();
  await dragOnPlan(gm, [0, 12], [2, 14]);
  await expect.poll(() => visibleCells(gm)).toBe(22);
  await idle(gm, settled);

  // Deshacer: saca el rectángulo y después el cuadrado, uno por vez
  await gm.locator("[data-paint-undo]").click();
  await expect.poll(() => visibleCells(gm)).toBe(13);
  await idle(gm, settled);
  await gm.locator("[data-paint-undo]").click();
  await expect.poll(() => visibleCells(gm)).toBe(4);
  await idle(gm, settled);

  // Revelar la sala A (desde su ficha) suma sus 16 casillas a las 4 pintadas
  await pickDirectTool(gm, "look");
  await roomById(gm, roomA).click({ position: { x: 4, y: 4 } });
  await gm.locator("[data-room-play-reveal]").click();
  await expect(roomById(gm, roomA)).toHaveAttribute("data-room-revealed", "true");
  await expect.poll(() => visibleCells(gm)).toBe(20);
  await idle(gm, settled);

  // Tapar sobre una sala revelada: cuatro casillas de la sala A dejan de verse aunque la sala siga revelada
  await pickDirectTool(gm, "paint");
  await gm.locator('[data-paint-mode="hide"]').click();
  await gm.locator('[data-paint-shape="brush"]').click();
  await gm.locator('[data-paint-size="2"]').click();
  await tapPlan(gm, 3, 3);
  await expect.poll(() => visibleCells(gm)).toBe(16);
  await expect(brush(gm, "hide")).toHaveCount(1);
  await expect(brush(gm, "show")).toHaveCount(1);
  await expect(roomById(gm, roomA)).toHaveAttribute("data-room-revealed", "true");
  await idle(gm, settled);
  await expect(error).toHaveCount(0);

  // Todo quedó guardado: al recargar sigue lo mismo (sala revelada, lo mostrado y lo tapado)
  await gm.reload();
  await startDirecting(gm);
  await expect(roomById(gm, roomA)).toHaveAttribute("data-room-revealed", "true");
  await expect(brush(gm, "show")).toHaveCount(1);
  await expect(brush(gm, "hide")).toHaveCount(1);
  await expect.poll(() => visibleCells(gm)).toBe(16);

  // «Borrar pincel»: si se cancela el diálogo no pasa nada; si se acepta, se va todo lo pintado y la sala sigue revelada
  await pickDirectTool(gm, "paint");
  accept = false;
  await gm.locator("[data-paint-clear]").click();
  await expect.poll(() => dialogs.length).toBe(1);
  expect(dialogs[0]).toContain("Borrar todo lo pintado");
  await expect(brush(gm)).toHaveCount(2);
  accept = true;
  await gm.locator("[data-paint-clear]").click();
  await expect.poll(() => dialogs.length).toBe(2);
  await expect(brush(gm)).toHaveCount(0);
  await expect.poll(() => visibleCells(gm)).toBe(16); // la sala A entera otra vez (se fueron las 4 mostradas y las 4 tapadas)
  await expect(roomById(gm, roomA)).toHaveAttribute("data-room-revealed", "true");
  await idle(gm, settled);
  await gm.reload();
  await startDirecting(gm);
  await expect(brush(gm)).toHaveCount(0);
  await expect.poll(() => visibleCells(gm)).toBe(16);

  // «Ocultar piso» oculta las salas Y borra lo pintado; «Deshacer» devuelve las dos cosas
  await pickDirectTool(gm, "paint");
  await gm.locator('[data-paint-mode="show"]').click();
  await tapPlan(gm, 12, 9);
  await expect.poll(() => visibleCells(gm)).toBe(16 + 1); // (al recargar el pincel vuelve a tamaño 1)
  await expect(brush(gm, "show")).toHaveCount(1);
  await idle(gm, settled);
  await gm.locator("[data-direct-hide-floor]").click();
  await expect(counts(gm)).toContainText("Reveladas 0/2");
  await expect(brush(gm)).toHaveCount(0);
  await expect.poll(() => visibleCells(gm)).toBe(0);
  await expect(gm.locator("[data-paint-undo]")).toBeDisabled();
  await idle(gm, settled);
  await gm.locator("[data-direct-undo]").click();
  await expect(counts(gm)).toContainText("Reveladas 1/2");
  await expect.poll(() => visibleCells(gm)).toBe(16 + 1);
  await idle(gm, settled);
  await gm.locator("[data-direct-hide-floor]").click();
  await expect.poll(() => visibleCells(gm)).toBe(0);
  await idle(gm, settled);
  await gm.reload();
  await startDirecting(gm);
  await expect(counts(gm)).toContainText("Reveladas 0/2");
  await expect(brush(gm)).toHaveCount(0);
  await expect.poll(() => visibleCells(gm)).toBe(0);
  await expect(error).toHaveCount(0);

  await removeDungeon(gm, name);
});

test("Fichas: el GM pone, arrastra (con y sin «Revelar al entrar»), toca una casilla, pone a todos y quita fichas; queda guardado", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const name = `Fichas e2e ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  const settled = trackWrites(gm);
  try {
    const { roomA, roomB } = await dungeonToDirect(gm, name, "Solo de Ana");
    const room = (id: string) => roomById(gm, id);
    const error = gm.locator("[data-dungeon-error]");
    const lyra = tokenOf(gm, LYRA_SOLO);
    const lyraSel = `[data-token-participation="${LYRA_SOLO}"]`;
    const row = gm.locator(`[data-token-row="${LYRA_SOLO}"]`);

    // La herramienta Jugadores abre el panel con los jugadores de la partida, todavía sin ficha
    await startDirecting(gm);
    await expect(gm.locator("[data-direct-panel]")).toContainText("Partida: Solo de Ana");
    await expect(counts(gm)).toContainText("Reveladas 0/2");
    await pickDirectTool(gm, "players");
    await expect(gm.locator("[data-token-panel]")).toBeVisible();
    await expect(row).toHaveAttribute("data-token-place", "none");
    await expect(gm.locator("[data-token]")).toHaveCount(0);
    // «Revelar al entrar» es el mismo interruptor que el de la ficha del grupo, pero se ve uno solo según la herramienta:
    // acá el de las fichas (el del grupo no está) y, al apagarlo, el de la herramienta Grupo lo muestra apagado
    await expect(gm.locator("[data-reveal-on-enter]")).toHaveCount(0);
    await expect(gm.locator("[data-tokens-reveal-on-enter]")).toBeChecked();
    await gm.locator("[data-tokens-reveal-on-enter]").uncheck();
    await pickDirectTool(gm, "party");
    await expect(gm.locator("[data-tokens-reveal-on-enter]")).toHaveCount(0);
    await expect(gm.locator("[data-reveal-on-enter]")).not.toBeChecked();
    await pickDirectTool(gm, "players");
    await expect(gm.locator("[data-tokens-reveal-on-enter]")).not.toBeChecked();

    // Poner a Lyra: aparece su ficha en la primera sala (una casilla de A o de B, según el orden de las salas)
    await gm.locator(`[data-token-put="${LYRA_SOLO}"]`).click();
    await expect(lyra).toHaveCount(1);
    await expect(row).toHaveAttribute("data-token-place", "here");
    await expect(gm.locator(`[data-token-put="${LYRA_SOLO}"]`)).toHaveCount(0); // ya está en el plano
    await idle(gm, settled);
    const first = await tokenCell(gm, lyraSel);
    expect(first).not.toBeNull();

    // Arrastrarla a la sala A SIN «Revelar al entrar»: se mueve y la sala sigue oculta
    const toA: [number, number] = first?.col === 4 && first.row === 4 ? [3, 3] : [4, 4];
    await dragToken(gm, lyraSel, toA);
    await expect.poll(() => tokenCell(gm, lyraSel)).toEqual({ col: toA[0], row: toA[1] });
    await expect(room(roomA)).toHaveAttribute("data-room-revealed", "false");
    await expect(counts(gm)).toContainText("Reveladas 0/2");
    await idle(gm, settled);

    // CON «Revelar al entrar»: soltarla sobre la sala B la revela y la marca visitada
    await gm.locator("[data-tokens-reveal-on-enter]").check();
    await expect(gm.locator("[data-tokens-reveal-on-enter]")).toBeChecked();
    await dragToken(gm, lyraSel, [8, 4]);
    await expect.poll(() => tokenCell(gm, lyraSel)).toEqual({ col: 8, row: 4 });
    await expect(room(roomB)).toHaveAttribute("data-room-revealed", "true");
    await expect(gm.locator(`[data-room-visited="${roomB}"]`)).toHaveCount(1);
    await expect(room(roomA)).toHaveAttribute("data-room-revealed", "false");
    await expect(counts(gm)).toContainText("Reveladas 1/2");
    await idle(gm, settled);

    // Soltarla fuera de toda sala solo la mueve (no revela nada nuevo)
    await dragToken(gm, lyraSel, [13, 10]);
    await expect.poll(() => tokenCell(gm, lyraSel)).toEqual({ col: 13, row: 10 });
    await expect(counts(gm)).toContainText("Reveladas 1/2");
    await idle(gm, settled);

    // Quitarla (con su botón) y «Poner a todos»: vuelve a la primera sala, porque ahora es la única sin ficha
    const lyraId = await lyra.getAttribute("data-token-id");
    await gm.locator(`[data-token-remove="${lyraId}"]`).click();
    await expect(lyra).toHaveCount(0);
    await expect(row).toHaveAttribute("data-token-place", "none");
    await expect(gm.locator("[data-token-put-all]")).toBeEnabled();
    await idle(gm, settled);
    await gm.locator("[data-token-put-all]").click();
    await expect(lyra).toHaveCount(1);
    await expect(row).toHaveAttribute("data-token-place", "here");
    await expect(gm.locator("[data-token-put-all]")).toBeDisabled(); // ya nadie está sin ficha
    await idle(gm, settled);

    // Elegir a Lyra en la lista y tocar una casilla del plano la lleva ahí
    await gm.locator(`[data-token-pick="${LYRA_SOLO}"]`).click();
    await expect(gm.locator("[data-token-picked]")).toBeVisible();
    await tapPlan(gm, 16, 3);
    await expect.poll(() => tokenCell(gm, lyraSel)).toEqual({ col: 16, row: 3 });
    await idle(gm, settled);
    await expect(error).toHaveCount(0);

    // Todo quedó guardado: al recargar, la ficha está donde se dejó y la sala B sigue revelada
    await gm.reload();
    await startDirecting(gm);
    await pickDirectTool(gm, "players");
    await expect(lyra).toHaveCount(1);
    await expect.poll(() => tokenCell(gm, lyraSel)).toEqual({ col: 16, row: 3 });
    await expect(room(roomB)).toHaveAttribute("data-room-revealed", "true");
    await expect(gm.locator(`[data-room-visited="${roomB}"]`)).toHaveCount(1);
    await expect(row).toHaveAttribute("data-token-place", "here");

    // Quitar la ficha se guarda también
    const savedId = await lyra.getAttribute("data-token-id");
    await gm.locator(`[data-token-remove="${savedId}"]`).click();
    await expect(lyra).toHaveCount(0);
    await idle(gm, settled);
    await gm.reload();
    await startDirecting(gm);
    await pickDirectTool(gm, "players");
    await expect(gm.locator("[data-token]")).toHaveCount(0);
    await expect(row).toHaveAttribute("data-token-place", "none");
    await expect(error).toHaveCount(0);

    await removeDungeon(gm, name);
  } finally {
    // (las demás pruebas del archivo juegan «Los Lobos»; la partida en curso es del mundo y se queda donde se la deje)
    await playLosLobos(gm);
  }
});

test("Dirigir 2b: el estado de ejemplo del seed (niebla pintada y fichas) se ve en «Cripta de prueba» y no se mezcla con la del canario", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const gm = await person(browser, GM);
  await playLosLobos(gm);

  // Cripta de prueba, planta baja (20 × 14): Entrada (16 casillas) y Pasillo (8) revelados; 4 casillas de la Entrada tapadas
  // con el pincel y 6 de los sarcófagos (que siguen sin revelar) mostradas: 16 + 8 − 4 + 6 = 26 casillas visibles
  await gm.goto(SEED_DUNGEON);
  await expect(gm.getByRole("heading", { name: "Cripta de prueba", level: 1 })).toBeVisible();
  await startDirecting(gm);
  await expect(brush(gm, "show")).toHaveCount(1);
  await expect(brush(gm, "hide")).toHaveCount(1);
  await expect.poll(() => visibleCells(gm, COLS, SEED_ROWS)).toBe(26);
  // las fichas de Los Lobos: Lyra en la Entrada y Tork en el Pasillo
  await expect(gm.locator("[data-token]")).toHaveCount(2);
  await expect
    .poll(() => tokenCell(gm, `[data-token-participation="${LYRA}"]`))
    .toEqual({ col: 3, row: 2 });
  await expect
    .poll(() => tokenCell(gm, `[data-token-participation="${TORK}"]`))
    .toEqual({ col: 7, row: 3 });
  // El Pincel: nada se pintó en esta sesión (no hay qué deshacer), pero sí hay algo que borrar
  await pickDirectTool(gm, "paint");
  await expect(gm.locator("[data-paint-undo]")).toBeDisabled();
  await expect(gm.locator("[data-paint-clear]")).toBeEnabled();
  // y el panel Jugadores las ve a las dos en el plano
  await pickDirectTool(gm, "players");
  await expect(gm.locator(`[data-token-row="${LYRA}"]`)).toHaveAttribute(
    "data-token-place",
    "here",
  );
  await expect(gm.locator(`[data-token-row="${TORK}"]`)).toHaveAttribute(
    "data-token-place",
    "here",
  );

  // El Subsuelo (otro piso) no tiene niebla pintada ni fichas
  const subsuelo = gm.getByRole("link", { name: "Subsuelo", exact: true });
  await subsuelo.click();
  await expect(subsuelo).toHaveAttribute("aria-current", "page");
  await startDirecting(gm);
  await pickDirectTool(gm, "players");
  await expect(brush(gm)).toHaveCount(0);
  await expect(gm.locator("[data-token]")).toHaveCount(0);
  await expect(gm.locator(`[data-token-row="${LYRA}"]`)).toHaveAttribute(
    "data-token-place",
    "other",
  );

  // La mazmorra del canario tiene su propia ficha suelta (sin jugador) y nada de lo de la Cripta
  await gm.goto(CANARY_DUNGEON);
  await expect(gm.getByRole("heading", { name: "CANARIO-mazmorra", level: 1 })).toBeVisible();
  await startDirecting(gm);
  await expect(gm.locator("[data-token]")).toHaveCount(1);
  await expect(gm.locator("[data-token]")).not.toHaveAttribute("data-token-participation", /.+/);
  await expect(gm.locator("[data-token]")).toHaveAttribute("aria-label", /CANARIO-mazmorra/);
  await expect(brush(gm)).toHaveCount(0);
});

test("Dirigir 2b: Ana (que juega la misma partida) ve lo pintado y las fichas de la Cripta, pero no la sala que solo se pintó ni la ficha suelta del canario", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  // Control: el GM sí ve la niebla y las fichas del seed (así los «no» de Ana significan algo)
  const gm = await person(browser, GM);
  await playLosLobos(gm);
  await gm.goto(SEED_DUNGEON);
  await startDirecting(gm);
  await expect(gm.locator("[data-fog-layer]")).toHaveCount(1);
  await expect(gm.locator("[data-token]")).toHaveCount(2);

  const ana = await person(browser, "ana@wiki.local");
  // (la ficha suelta del canario lleva «CANARIO-mazmorra» en su nombre: no puede salir en ninguna respuesta)
  const leaked = watchLeaks(ana, ["CANARIO-mazmorra"]);
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(SEED_DUNGEON);
  await expect(ana.getByRole("heading", { name: "Cripta de prueba", level: 1 })).toBeVisible();
  // Las dos fichas de «Los Lobos» (Lyra y Tork), con su nombre; sin las herramientas del GM
  await expect(ana.locator("[data-token]")).toHaveCount(2);
  await expect(ana.locator('[data-token][aria-label*="Lyra"]')).toHaveCount(1);
  await expect(ana.locator('[data-token][aria-label*="Tork"]')).toHaveCount(1);
  await expect(
    ana.locator("[data-fog-layer], [data-fog-brush], [data-token-panel], [data-direct-panel]"),
  ).toHaveCount(0);
  // Lo mostrado con el pincel (11–13, 2–3: 6 casillas) se ve, pero la sala de los sarcófagos que lo rodea sigue sin existir
  await expect(ana.locator('[data-visible-run^="11,2,"]')).toHaveCount(1);
  await expect(ana.locator(`[data-room-id="${SARCOFAGOS}"]`)).toHaveCount(0);
  await expect(ana.locator("[data-room-id]")).toHaveCount(2);
  // Lo tapado (4–5, 4–5, dentro de la Entrada) no se ve aunque la sala esté revelada: la fila 4 queda cortada en la columna 4
  await expect(ana.locator('[data-visible-run^="4,4,"]')).toHaveCount(0);
  // La ficha suelta de la mazmorra del canario no existe para ella
  await ana.goto(CANARY_DUNGEON);
  await expect(ana.getByText("Página no encontrada")).toBeVisible();
  expect(await ana.content()).not.toContain("CANARIO-mazmorra");
  expect(await leaked()).toEqual([]);
});
