import { expect, type Page, type Request, test } from "@playwright/test";
import { person, playAsLyra, playLosLobos, watchLeaks } from "./helpers";

// Mazmorras (etapa 2a): el GM dirige la mazmorra para la partida en curso («Los Lobos»): revela salas, abre puertas, resuelve
// pines y mueve al grupo; el estado queda guardado por partida. Ana (que juega esa misma partida) ve solo lo revelado.
// Las pruebas que cambian cosas crean su propia mazmorra con un nombre único y la borran al terminar; las que solo miran
// usan el estado de ejemplo del seed («Cripta de prueba» y la del canario) y no lo tocan.
const GM = "gm@wiki.local";
const SEED_DUNGEON = "/w/eldoria/mazmorras/e1d00000-0000-4000-8000-000000000d80";
const CANARY_DUNGEON = "/w/eldoria/mazmorras/e1d00000-0000-4000-8000-000000000d90";
const ENTRADA = "e1d00000-0000-4000-8000-000000000d83";
const PASILLO = "e1d00000-0000-4000-8000-000000000d84";
const SARCOFAGOS = "e1d00000-0000-4000-8000-000000000d85";
const PUERTA_ENTRADA = "e1d00000-0000-4000-8000-000000000d88";
const PIN_VESNA = "e1d00000-0000-4000-8000-000000000d8a";
const PIN_ESQUELETOS = "e1d00000-0000-4000-8000-000000000d8b";
const CANARY_REVEALED = "e1d00000-0000-4000-8000-000000000d92";
const CANARY_HIDDEN = "e1d00000-0000-4000-8000-000000000d93";

// La mazmorra nueva trae un piso de 20 × 15 casillas
const COLS = 20;

const rooms = (page: Page) => page.locator("[data-room-id]");
const roomById = (page: Page, id: string) => page.locator(`[data-room-id="${id}"]`);
const editToggle = (page: Page) => page.locator("[data-edit-toggle]");
const directToggle = (page: Page) => page.locator("[data-direct-toggle]");
const counts = (page: Page) => page.locator("[data-direct-counts]");
const partyPlace = (page: Page) => page.locator("[data-direct-party-place]");
const pickTool = (page: Page, tool: string) => page.locator(`[data-tool="${tool}"]`).click();
const pickDirectTool = (page: Page, tool: string) =>
  page.locator(`[data-direct-tool="${tool}"]`).click();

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
 * ninguno: mientras un cambio está en vuelo la pantalla ignora los toques sobre lo mismo, y recargar lo cortaría.
 * (`waitForLoadState("networkidle")` no sirve: una vez alcanzado, vuelve enseguida.)
 */
function trackWrites(page: Page) {
  const pending = new Set<Request>();
  page.on("request", (request) => {
    if (request.method() === "POST") pending.add(request);
  });
  page.on("requestfinished", (request) => pending.delete(request));
  page.on("requestfailed", (request) => pending.delete(request));
  return () => expect.poll(() => pending.size, { message: "guardados en vuelo" }).toBe(0);
}

/** El punto de una casilla del plano en la pantalla (`fx`, `fy` = dónde dentro de la casilla: 0.5 es el centro). */
async function planPoint(page: Page, col: number, row: number, fx = 0.5, fy = 0.5) {
  const svg = page.locator("[data-dungeon-canvas] > svg");
  await svg.scrollIntoViewIfNeeded();
  const box = (await svg.boundingBox())!;
  const cell = box.width / COLS; // el zoom (por defecto 28 px por casilla) sale del propio plano
  return { x: box.x + (col + fx) * cell, y: box.y + (row + fy) * cell };
}

/** El botón de la ficha que muestra u oculta la sala elegida. */
const revealButton = (page: Page) => page.locator("[data-room-play-reveal]");
const undoButton = (page: Page) => page.locator("[data-direct-undo]");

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

/** Con la herramienta Pin crea un pin en una casilla (la de `data-pin-visible` se deja como esté si `visible` es nulo). */
async function placePin(
  page: Page,
  cell: [number, number],
  label: string,
  visible: boolean | null = null,
) {
  const before = await page.locator("[data-pin-id]").count();
  await pickTool(page, "pin");
  await tapPlan(page, ...cell);
  const form = page.locator("[data-pin-form]");
  await expect(form).toBeVisible();
  await form.locator("[data-pin-kind]").selectOption("note");
  await form.locator("[data-pin-label]").fill(label);
  if (visible !== null) await form.locator("[data-pin-visible]").setChecked(visible);
  await form.locator("[data-pin-save]").click();
  await expect(form).toHaveCount(0);
  await expect(page.locator("[data-pin-id]")).toHaveCount(before + 1);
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

/** Una mazmorra nueva con dos salas pegadas, una puerta entre ellas y un pin en la primera; el GM juega «Los Lobos». */
async function dungeonToDirect(gm: Page, name: string) {
  const url = await createDungeon(gm, name);
  await startEditing(gm);
  await pickTool(gm, "room");
  await drawRoom(gm, [2, 2], [5, 5]); // columnas 2–5
  await drawRoom(gm, [6, 2], [9, 5]); // columnas 6–9: pegada a la primera
  await pickTool(gm, "door");
  const edge = await planPoint(gm, 6, 3, 0, 0.5);
  await gm.mouse.move(edge.x, edge.y);
  await expect(gm.locator("[data-door-highlight]")).toBeAttached();
  await gm.mouse.click(edge.x, edge.y);
  await expect(gm.locator("[data-door]")).toHaveCount(1);
  // (en la esquina de la sala: así el pin no tapa la ficha del grupo, que se dibuja en el centro)
  await placePin(gm, [5, 5], "Guardias");
  await stopEditing(gm);
  // (en una base limpia puede no haber partida en curso; después de elegirla se vuelve a la mazmorra)
  await playLosLobos(gm);
  await gm.goto(url);
  await expect(gm.getByRole("heading", { name, level: 1 })).toBeVisible();
  return url;
}

// --- Pruebas ------------------------------------------------------------------------------------------------

test("Dirigir: el GM revela salas, abre una puerta, resuelve un pin y mueve al grupo; todo queda guardado", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const name = `Dirigir e2e ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  const settled = trackWrites(gm);
  // Los botones del piso y «Revelar tocando salas» preguntan antes: se contesta según `accept`
  const dialogs: string[] = [];
  let accept = true;
  gm.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void (accept ? dialog.accept() : dialog.dismiss());
  });
  await dungeonToDirect(gm, name);
  const [roomA, roomB] = await rooms(gm).evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-room-id") ?? ""),
  );
  const room = (id: string | undefined) => roomById(gm, id!);
  const error = gm.locator("[data-dungeon-error]");

  // Dirigir: sin nada revelado, con el grupo todavía fuera del plano
  await startDirecting(gm);
  await expect(counts(gm)).toHaveText("Reveladas 0/2 · Pines resueltos 0/1");
  await expect(room(roomA)).toHaveAttribute("data-room-revealed", "false");
  await expect(room(roomB)).toHaveAttribute("data-room-revealed", "false");
  await expect(gm.locator("[data-party-token]")).toHaveCount(0);
  await expect(partyPlace(gm)).toHaveText("El grupo todavía no está en el plano.");

  // «Dirigir» arranca en «Mirar»: tocar una sala abre su ficha y no la revela. Revelar es un botón, y se deshace
  await expect(gm.locator('[data-direct-tool="look"]')).toHaveAttribute("aria-pressed", "true");
  await expect(undoButton(gm)).toBeDisabled();
  await room(roomA).click({ position: { x: 4, y: 4 } });
  await expect(gm.locator(`[data-room-play="${roomA}"]`)).toBeVisible();
  await expect(room(roomA)).toHaveAttribute("data-room-revealed", "false");
  await expect(undoButton(gm)).toBeDisabled(); // (no hubo ningún cambio)
  await revealButton(gm).click();
  await expect(room(roomA)).toHaveAttribute("data-room-revealed", "true");
  await settled();
  await undoButton(gm).click();
  await expect(room(roomA)).toHaveAttribute("data-room-revealed", "false");
  await expect(undoButton(gm)).toBeDisabled();
  await settled();

  // Grupo sin «Revelar al entrar»: llega a la sala A y esta sigue oculta
  await pickDirectTool(gm, "party");
  // (el interruptor se ve solo con la herramienta Grupo: con la de Jugadores se ve el de las fichas, que es el mismo estado)
  await expect(gm.locator("[data-reveal-on-enter]")).toBeChecked();
  await gm.locator("[data-reveal-on-enter]").uncheck();
  await room(roomA).click({ position: { x: 4, y: 4 } });
  await expect(gm.locator("[data-party-token]")).toHaveCount(1);
  await expect(partyPlace(gm)).toHaveText("El grupo está en «Sala».");
  await expect(room(roomA)).toHaveAttribute("data-room-revealed", "false");
  await expect(gm.locator(`[data-room-visited="${roomA}"]`)).toHaveCount(0);

  // Con «Revelar al entrar», arrastrar la ficha a la sala B la revela y la marca visitada
  await settled();
  await gm.locator("[data-reveal-on-enter]").check();
  // (primero el destino: medirlo desplaza la pantalla hasta el plano, y la ficha se mide ya en su lugar definitivo)
  const target = await planPoint(gm, 8, 4);
  const token = await gm.locator("[data-party-token]").boundingBox();
  await gm.mouse.move(token!.x + token!.width / 2, token!.y + token!.height / 2);
  await gm.mouse.down();
  await gm.mouse.move(target.x, target.y, { steps: 6 });
  await gm.mouse.up();
  await expect(room(roomB)).toHaveAttribute("data-room-revealed", "true");
  await expect(gm.locator(`[data-room-visited="${roomB}"]`)).toHaveCount(1);
  await expect(room(roomA)).toHaveAttribute("data-room-revealed", "false");
  await expect(counts(gm)).toHaveText("Reveladas 1/2 · Pines resueltos 0/1");

  // «Revelar tocando salas» está plegado al final y pregunta al activarlo; con él, tocar la sala la revela u oculta
  await settled();
  await gm.locator("[data-tap-reveal] summary").click();
  accept = false;
  await pickDirectTool(gm, "reveal");
  await expect.poll(() => dialogs.length).toBe(1);
  await expect(gm.locator('[data-direct-tool="reveal"]')).toHaveAttribute("aria-pressed", "false");
  accept = true;
  await pickDirectTool(gm, "reveal");
  await expect(gm.locator('[data-direct-tool="reveal"]')).toHaveAttribute("aria-pressed", "true");
  await room(roomA).click({ position: { x: 4, y: 4 } });
  await expect(room(roomA)).toHaveAttribute("data-room-revealed", "true");
  await expect(counts(gm)).toHaveText("Reveladas 2/2 · Pines resueltos 0/1");
  await settled();
  await room(roomA).click({ position: { x: 4, y: 4 } });
  await expect(room(roomA)).toHaveAttribute("data-room-revealed", "false");
  await expect(counts(gm)).toHaveText("Reveladas 1/2 · Pines resueltos 0/1");

  // «Revelar piso» pregunta: si se cancela no cambia nada
  await settled();
  accept = false;
  await gm.locator("[data-direct-reveal-floor]").click();
  await expect.poll(() => dialogs.at(-1)).toContain("todas las salas de este piso");
  await expect(counts(gm)).toHaveText("Reveladas 1/2 · Pines resueltos 0/1");
  accept = true;
  await gm.locator("[data-direct-reveal-floor]").click();
  await expect(counts(gm)).toHaveText("Reveladas 2/2 · Pines resueltos 0/1");
  await settled();
  await gm.locator("[data-direct-hide-floor]").click();
  await expect(counts(gm)).toHaveText("Reveladas 0/2 · Pines resueltos 0/1");
  await expect(room(roomA)).toHaveAttribute("data-room-revealed", "false");
  await expect(room(roomB)).toHaveAttribute("data-room-revealed", "false");
  await settled();
  await gm.locator("[data-direct-reveal-floor]").click();
  await expect(counts(gm)).toHaveText("Reveladas 2/2 · Pines resueltos 0/1");

  // Puerta: cerrada → abierta → cerrada (se hace clic en el borde: la zona de toque es una línea sin ancho)
  await pickDirectTool(gm, "door");
  const door = gm.locator("[data-door]");
  await expect(door).toHaveAttribute("data-door-state", "closed");
  // (se espera a que no haya nada en vuelo y el punto se mide en cada clic: al refrescarse la pantalla el plano puede correrse)
  const clickDoor = async () => {
    await settled();
    await tapPlan(gm, 6, 3, 0, 0.5);
  };
  await clickDoor();
  await expect(door).toHaveAttribute("data-door-state", "open");
  await settled();
  await clickDoor();
  await expect(door).toHaveAttribute("data-door-state", "closed");
  await settled();
  await clickDoor();
  await expect(door).toHaveAttribute("data-door-state", "open");
  await settled();

  // Pin: tocarlo lo resuelve
  await pickDirectTool(gm, "pin");
  const pin = gm.locator("[data-pin-id]");
  await pin.click();
  await expect(pin).toHaveAttribute("data-pin-resolved", "true");
  await expect(counts(gm)).toHaveText("Reveladas 2/2 · Pines resueltos 1/1");
  await expect(error).toHaveCount(0);

  // Todo quedó guardado: al recargar (y volver a Dirigir) se ve lo mismo, con el grupo en la sala B
  await settled();
  await gm.reload();
  await startDirecting(gm);
  await expect(counts(gm)).toHaveText("Reveladas 2/2 · Pines resueltos 1/1");
  await expect(room(roomA)).toHaveAttribute("data-room-revealed", "true");
  await expect(room(roomB)).toHaveAttribute("data-room-revealed", "true");
  await expect(gm.locator("[data-door]")).toHaveAttribute("data-door-state", "open");
  await expect(gm.locator("[data-pin-id]")).toHaveAttribute("data-pin-resolved", "true");
  await expect(gm.locator("[data-party-token]")).toHaveCount(1);
  await expect(gm.locator(`[data-room-visited="${roomB}"]`)).toHaveCount(1);
  await expect(partyPlace(gm)).toHaveText("El grupo está en «Sala».");

  // «Ocultar piso» también devuelve la puerta a su estado de fábrica, y se guarda
  await gm.locator("[data-direct-hide-floor]").click();
  await expect(counts(gm)).toHaveText("Reveladas 0/2 · Pines resueltos 1/1");
  await expect(gm.locator("[data-door]")).toHaveAttribute("data-door-state", "closed");
  await settled();
  await gm.reload();
  await startDirecting(gm);
  await expect(counts(gm)).toHaveText("Reveladas 0/2 · Pines resueltos 1/1");
  await expect(gm.locator("[data-door]")).toHaveAttribute("data-door-state", "closed");

  // En un celular se dirige desde la ficha de la sala: mostrarla, traer al grupo, su puerta y su pin
  const screen = gm.viewportSize()!;
  await gm.setViewportSize({ width: 375, height: 812 });
  await expect(gm.locator('[data-direct-tool="look"]')).toHaveCount(0);
  await room(roomA).click({ position: { x: 4, y: 4 } });
  await expect(revealButton(gm)).toBeInViewport();
  await expect(room(roomA)).toHaveAttribute("data-room-revealed", "false");
  await revealButton(gm).click();
  await expect(room(roomA)).toHaveAttribute("data-room-revealed", "true");
  await settled();
  await gm.locator("[data-room-play-party]").click();
  await expect(gm.locator("[data-room-play-party]")).toHaveText("El grupo está acá");
  await settled();
  await gm.locator("[data-room-play-door]").click();
  await expect(gm.locator("[data-door]")).toHaveAttribute("data-door-state", "open");
  await settled();
  await gm.locator("[data-room-play-pin]").click();
  await expect(gm.locator("[data-pin-id]")).toHaveAttribute("data-pin-resolved", "false");
  await settled();
  await undoButton(gm).click();
  await expect(gm.locator("[data-pin-id]")).toHaveAttribute("data-pin-resolved", "true");
  await settled();
  await undoButton(gm).click();
  await expect(gm.locator("[data-door]")).toHaveAttribute("data-door-state", "closed");
  await settled();
  const wide = await gm.evaluate(() => document.documentElement.scrollWidth);
  expect(wide).toBeLessThanOrEqual(375);
  await gm.setViewportSize(screen);

  // Quitar al grupo: la ficha desaparece del plano
  await gm.locator("[data-direct-remove-party]").click();
  await expect(gm.locator("[data-party-token]")).toHaveCount(0);
  await expect(partyPlace(gm)).toHaveText("El grupo todavía no está en el plano.");
  await expect(error).toHaveCount(0);
  await settled();

  // Si se corta la red al guardar una sala, lo escrito no se pierde (ni al mirar otra sala) y se puede reintentar
  await directToggle(gm).click();
  await startEditing(gm);
  await pickTool(gm, "select");
  await room(roomA).click({ position: { x: 4, y: 4 } });
  const description = gm.locator('[data-room-field="description"]');
  const unsaved = gm.locator("[data-unsaved-rooms]");
  await gm.context().setOffline(true);
  await description.fill("Media página de descripción");
  await description.blur();
  await expect(unsaved).toBeVisible();
  await expect(description).toHaveValue("Media página de descripción");
  await room(roomB).click({ position: { x: 4, y: 4 } });
  await expect(description).toHaveValue("");
  await expect(unsaved).toBeVisible();
  await gm.context().setOffline(false);
  await gm.locator("[data-unsaved-retry]").click();
  await expect(unsaved).toHaveCount(0);
  await settled();
  await gm.reload();
  await startEditing(gm);
  await room(roomA).click({ position: { x: 4, y: 4 } });
  await expect(description).toHaveValue("Media página de descripción");

  await removeDungeon(gm, name);
});

test("Dirigir: el estado de ejemplo del seed se ve en «Cripta de prueba» y no se mezcla con el de la mazmorra del canario", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const gm = await person(browser, GM);
  await playLosLobos(gm);

  // Cripta de prueba, piso 1: la Entrada (con el grupo, visitada) y el Pasillo están revelados; Sarcófagos y Tesoro, no
  await gm.goto(SEED_DUNGEON);
  await expect(gm.getByRole("heading", { name: "Cripta de prueba", level: 1 })).toBeVisible();
  await startDirecting(gm);
  await expect(gm.locator("[data-direct-panel]")).toContainText("Partida: Los Lobos");
  await expect(counts(gm)).toHaveText("Reveladas 2/4 · Pines resueltos 1/5");
  await expect(roomById(gm, ENTRADA)).toHaveAttribute("data-room-revealed", "true");
  await expect(roomById(gm, PASILLO)).toHaveAttribute("data-room-revealed", "true");
  await expect(roomById(gm, SARCOFAGOS)).toHaveAttribute("data-room-revealed", "false");
  await expect(gm.locator('[data-room-revealed="true"]')).toHaveCount(2);
  await expect(gm.locator("[data-room-visited]")).toHaveCount(1);
  await expect(gm.locator(`[data-room-visited="${ENTRADA}"]`)).toHaveCount(1);
  await expect(gm.locator("[data-party-token]")).toHaveCount(1);
  await expect(partyPlace(gm)).toHaveText("El grupo está en «Entrada».");
  // La puerta Entrada ↔ Pasillo está abierta; la otra, cerrada
  await expect(gm.locator(`[data-door="${PUERTA_ENTRADA}"]`)).toHaveAttribute(
    "data-door-state",
    "open",
  );
  await expect(gm.locator('[data-door-state="open"]')).toHaveCount(1);
  await expect(gm.locator(`[data-pin-id="${PIN_VESNA}"]`)).toHaveAttribute(
    "data-pin-resolved",
    "true",
  );
  await expect(gm.locator(`[data-pin-id="${PIN_ESQUELETOS}"]`)).toHaveAttribute(
    "data-pin-resolved",
    "false",
  );
  await expect(gm.locator('[data-pin-resolved="true"]')).toHaveCount(1);

  // El pin marcado «Visible para jugadores» en el seed lo trae el formulario (modo Editar)
  await directToggle(gm).click();
  await startEditing(gm);
  await roomById(gm, ENTRADA).click({ position: { x: 4, y: 4 } });
  await gm.locator(`[data-pin-edit="${PIN_VESNA}"]`).click();
  await expect(gm.locator("[data-pin-form] [data-pin-visible]")).toBeChecked();
  await gm.locator("[data-pin-cancel]").click();
  await stopEditing(gm);

  // La mazmorra del canario no tiene nada revelado ni grupo en «Los Lobos»: las dos salas, ocultas
  await gm.goto(CANARY_DUNGEON);
  await expect(gm.getByRole("heading", { name: "CANARIO-mazmorra", level: 1 })).toBeVisible();
  await startDirecting(gm);
  await expect(counts(gm)).toHaveText("Reveladas 0/2 · Pines resueltos 0/2");
  await expect(roomById(gm, CANARY_REVEALED)).toHaveAttribute("data-room-revealed", "false");
  await expect(roomById(gm, CANARY_HIDDEN)).toHaveAttribute("data-room-revealed", "false");
  await expect(partyPlace(gm)).toHaveText("El grupo todavía no está en el plano.");
  // (la puerta secreta que une las dos salas no tiene estado: sigue oculta)
  await expect(gm.locator("[data-door]")).toHaveAttribute("data-door-state", "hidden");
});

test("Dirigir: el interruptor «Visible para jugadores» de un pin se guarda", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const name = `Visible e2e ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  const settled = trackWrites(gm);
  await createDungeon(gm, name);
  await startEditing(gm);
  await pickTool(gm, "room");
  await drawRoom(gm, [2, 2], [5, 5]);

  // Por defecto, los jugadores no ven el pin: se crea sin marcar y se vuelve a abrir
  await placePin(gm, [3, 3], "Cofre");
  const form = gm.locator("[data-pin-form]");
  const reopen = async () => {
    await pickTool(gm, "select");
    await rooms(gm)
      .first()
      .click({ position: { x: 4, y: 4 } });
    await gm.locator("[data-pin-edit]").first().click();
    await expect(form).toBeVisible();
  };
  await reopen();
  await expect(form.locator("[data-pin-visible]")).not.toBeChecked();

  // Se marca, se guarda y, al recargar la pantalla, sigue marcado
  await form.locator("[data-pin-visible]").check();
  await form.locator("[data-pin-save]").click();
  await expect(form).toHaveCount(0);
  await settled();
  await gm.reload();
  await startEditing(gm);
  await reopen();
  await expect(form.locator("[data-pin-visible]")).toBeChecked();

  // Se desmarca y también se guarda
  await form.locator("[data-pin-visible]").uncheck();
  await form.locator("[data-pin-save]").click();
  await expect(form).toHaveCount(0);
  await settled();
  await gm.reload();
  await startEditing(gm);
  await reopen();
  await expect(form.locator("[data-pin-visible]")).not.toBeChecked();
  await expect(gm.locator("[data-dungeon-error]")).toHaveCount(0);
  await form.locator("[data-pin-cancel]").click();

  await removeDungeon(gm, name);
});

test("Dirigir: generar un piso o el contenido de una sala avisa que se pierde el estado de las partidas", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const gm = await person(browser, GM);
  const dialogs: string[] = [];
  gm.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss(); // se cancela: no se genera nada y el seed queda como está
  });
  await gm.goto(SEED_DUNGEON);
  await expect(gm.getByRole("heading", { name: "Cripta de prueba", level: 1 })).toBeVisible();
  await startEditing(gm);

  // «Generar piso»: el piso ya tiene salas, así que el diálogo trae el aviso
  await gm.locator("[data-generate-open]").click();
  const warning = gm.locator("[data-generate-dialog] [data-generate-warning]");
  await expect(warning).toBeVisible();
  await expect(warning).toContainText("Esto reemplaza todo el contenido de este piso");
  await expect(warning).toContainText("lo que ya revelaste");
  await expect(warning).toContainText("los pines resueltos de todas las partidas");

  // «Generar contenido» de una sala con contenido: la confirmación dice lo mismo
  await rooms(gm).first().scrollIntoViewIfNeeded();
  await roomById(gm, ENTRADA).click({ position: { x: 4, y: 4 } });
  await gm.locator("[data-room-generate]").click();
  await expect.poll(() => dialogs.length).toBe(1);
  expect(dialogs[0]).toContain("Esto reemplaza la descripción");
  expect(dialogs[0]).toContain("los pines resueltos en todas las partidas");
  expect(dialogs[0]).toContain("«Visible para jugadores»");
  // (declinar no cambió nada: la sala conserva su texto del seed)
  await expect(gm.locator('[data-room-field="description"]')).toHaveValue(
    "El vestíbulo de la cripta.",
  );
});

test("Dirigir: Ana (que juega la misma partida) ve solo lo revelado de la Cripta y nada del canario", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  // Control: el GM sí dirige la Cripta para esa partida (así los «no» de Ana significan algo)
  const gm = await person(browser, GM);
  await playLosLobos(gm);
  await gm.goto(SEED_DUNGEON);
  await startDirecting(gm);
  await expect(counts(gm)).toHaveText("Reveladas 2/4 · Pines resueltos 1/5");

  const ana = await person(browser, "ana@wiki.local");
  const leaked = watchLeaks(ana, ["CANARIO-mazmorra"]);
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(SEED_DUNGEON);
  await expect(ana.getByRole("heading", { name: "Cripta de prueba", level: 1 })).toBeVisible();
  // Las dos salas reveladas (la Entrada con el grupo), con su texto para leer; el pin visible de la Entrada, resuelto
  await expect(ana.locator("svg[aria-label^='Plano de Cripta de prueba']")).toBeVisible();
  await expect(ana.locator("[data-room-id]")).toHaveCount(2);
  await expect(ana.locator(`[data-room-id="${ENTRADA}"]`)).toHaveAttribute(
    "data-room-party",
    ENTRADA,
  );
  await expect(ana.locator(`[data-panel-room="${ENTRADA}"]`)).toContainText(
    "Una escalera de piedra baja",
  );
  await expect(ana.locator(`[data-panel-room="${PASILLO}"]`)).toBeVisible();
  await expect(ana.locator(`[data-pin-id="${PIN_VESNA}"]`)).toHaveAttribute(
    "data-pin-resolved",
    "true",
  );
  // Lo oculto no está: ni las salas, ni los pines que no son visibles, ni lo que escribió el GM para sí
  await expect(
    ana.locator(`[data-room-id="${SARCOFAGOS}"], [data-panel-room="${SARCOFAGOS}"]`),
  ).toHaveCount(0);
  await expect(ana.locator(`[data-pin-id="${PIN_ESQUELETOS}"]`)).toHaveCount(0);
  await expect(ana.locator("[data-direct-panel]")).toHaveCount(0);
  const html = await ana.content();
  for (const hidden of [
    "Sala de los sarcófagos",
    "Guarida del jefe",
    "Esqueletos",
    "Trampa de pinchos",
    "Cofre antiguo",
    "Seis sarcófagos",
    "El vestíbulo de la cripta",
    "CANARIO-mazmorra",
  ])
    expect(html, hidden).not.toContain(hidden);
  // La mazmorra del canario no existe para ella
  await ana.goto(CANARY_DUNGEON);
  await expect(ana.getByText("Página no encontrada")).toBeVisible();
  expect(await ana.content()).not.toContain("CANARIO-mazmorra");
  expect(await leaked()).toEqual([]);
});

test("Etapa 2: un pin se muestra solo en esta partida, la trampa se tira y pasan los turnos", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const name = `Turnos e2e ${Date.now().toString(36)}`;
  const gm = await person(browser, GM);
  const settled = trackWrites(gm);
  gm.on("dialog", (dialog) => void dialog.accept());
  const url = await dungeonToDirect(gm, name);

  // El pin pasa a ser una trampa con una dificultad que nadie alcanza
  await startEditing(gm);
  await rooms(gm)
    .first()
    .click({ position: { x: 4, y: 4 } });
  await gm.locator("[data-pin-edit]").click();
  const form = gm.locator("[data-pin-form]");
  await form.locator("[data-pin-kind]").selectOption("trap");
  await form.locator('[data-pin-trap-field="checkTarget"]').fill("999");
  await form.locator('[data-pin-trap-field="damageDice"]').fill("hola");
  await form.locator("[data-pin-save]").click();
  await expect(form.getByRole("alert")).toContainText("Revisá la trampa");
  await form.locator('[data-pin-trap-field="damageDice"]').fill("1d2 + 40");
  await form.locator("[data-pin-save]").click();
  await expect(form).toHaveCount(0);
  await stopEditing(gm);

  await startDirecting(gm);
  await revealButton(gm).click();
  await settled();
  const trap = gm.locator("[data-trap]");
  await trap.locator("[data-trap-check]").click();
  await expect(trap.locator("[data-trap-result]")).toContainText("no llega a la dificultad 999");
  await trap.locator("[data-trap-damage]").click();
  await expect(trap.locator("[data-trap-result]")).toHaveText(/^Daño: 4[12]\.$/);

  // La sala se ve, el pin no; al mostrarlo aparece, sin la dificultad ni los turnos del GM
  const ana = await person(browser, "ana@wiki.local");
  const leaked = watchLeaks(ana, ["CANARIO-", "Tres ratas e2e", "1d2 + 40"]);
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(url);
  await expect(ana.locator("[data-room-id]")).toHaveCount(1);
  await expect(ana.locator("[data-pin-id]")).toHaveCount(0);
  const eye = gm.locator("[data-room-play-pin-reveal]");
  await eye.click();
  await expect(eye).toHaveAttribute("aria-label", /^Ocultar/);
  await settled();
  await ana.reload();
  await expect(ana.locator("[data-pin-id]")).toHaveCount(1);

  // Turnos: con el dado en 1 hay encuentro seguro
  const clock = gm.locator("[data-dungeon-clock]");
  await clock.locator("[data-clock-settings]").click();
  await clock.getByLabel("Turnos de luz que quedan").fill("1");
  await clock.getByLabel("Buscar encuentro cada").fill("1");
  await clock.getByLabel("Dado del encuentro").fill("1");
  await clock.getByLabel("Encuentros posibles, uno por renglón").fill("Tres ratas e2e");
  await clock.locator("[data-clock-save]").click();
  await expect(clock.locator("[data-clock-turn]")).toContainText("queda 1 turno de luz");
  await clock.locator("[data-clock-advance]").click();
  await expect(clock.locator("[data-clock-turn]")).toHaveText("Turno 1 · Sin luz");
  await expect(clock.locator("[data-clock-roll]")).toHaveText("Encuentro: Tres ratas e2e");
  await settled();

  // Deshacer devuelve el pin a como estaba, y todo sigue después de recargar
  await undoButton(gm).click();
  await expect(eye).toHaveAttribute("aria-label", /^Mostrar/);
  await settled();
  await gm.reload();
  await startDirecting(gm);
  await expect(clock.locator("[data-clock-turn]")).toHaveText("Turno 1 · Sin luz");
  await ana.reload();
  await expect(ana.locator("[data-room-id]")).toHaveCount(1);
  await expect(ana.locator("[data-pin-id]")).toHaveCount(0);
  expect(await leaked()).toEqual([]);
  await removeDungeon(gm, name);
});
