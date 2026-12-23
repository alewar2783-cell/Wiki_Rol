import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { openContext, playAs, playAsLyra, playLosLobos, signIn, watchLeaks } from "./helpers";

// Editar el grafo (F10b) de punta a punta: conexiones manuales desde el panel «Conexiones» de una página y arrastrando en el
// lienzo («Conectar»), nodos fijados y lo que ven (o no) Ana y Bruno. El lienzo es un <canvas>: se arrastra con el ratón
// sobre las posiciones que el contenedor publica (`data-node-positions`, relativas al contenedor) y se lee lo que deja
// escrito (`data-graph-pinned`, `data-graph-edges`).
//
// Todo lo que se crea aquí lleva «E2E-» en la etiqueta y toca a «Aldric III» (el seed no lo conecta con nadie que Ana vea):
// `purge` lo borra antes y después de cada prueba, así que se puede repetir. Los nodos fijados en el seed no se tocan.
const GM = "gm@wiki.local";
const ANA = "ana@wiki.local";
const BRUNO = "bruno@wiki.local";

const GRAPH = "/w/eldoria/grafo";
const ID = (suffix: string) => `e1d00000-0000-4000-8000-000000000${suffix}`;
const ALDRIC = ID("106");
const VESNA = ID("115");
const VESNA_PAGE = `/w/eldoria/p/${VESNA}`;
const ALDRIC_PAGE = `/w/eldoria/p/${ALDRIC}`;
const FOCUS = `${GRAPH}?foco=${ALDRIC}`; // Aldric III y la Capitana Vesna (la une un bloque `gm`)

const canvasOf = (scope: Page | Locator) => scope.locator("[data-graph-ready]:visible");

async function readyCanvas(scope: Page | Locator) {
  const canvas = canvasOf(scope);
  await expect(canvas).toHaveAttribute("data-graph-ready", "true", { timeout: 45_000 });
  return canvas;
}

async function positionsOf(canvas: Locator): Promise<Record<string, [number, number]>> {
  const raw = await canvas.getAttribute("data-node-positions");
  expect(raw, "sin data-node-positions: el lienzo aún no terminó").not.toBeNull();
  return JSON.parse(raw!);
}

const pinnedIds = async (canvas: Locator) =>
  ((await canvas.getAttribute("data-graph-pinned")) ?? "").split(",").filter(Boolean);

/** Un arrastre de verdad (botón abajo, varios pasos, botón arriba) entre dos puntos de la página. */
async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(from[0], from[1]);
  await page.mouse.down();
  await page.mouse.move(from[0] + 4, from[1] + 4, { steps: 3 }); // empieza el arrastre
  await page.mouse.move(to[0], to[1], { steps: 12 });
  await page.mouse.up();
}

/** Una persona con su propio navegador, vigilada (todo lo que reciba). */
async function watched(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  const leaks = watchLeaks(page, ["CANARIO-conexion"]);
  await signIn(page, email);
  return { page, leaks };
}

/** Despliega el panel «Conexiones» de la página abierta (si ya está desplegado lo deja así) y devuelve el panel. */
async function openPanel(page: Page) {
  const panel = page.getByRole("region", { name: "Conexiones", exact: true });
  const toggle = panel.getByRole("button", { name: "Conexiones" });
  await page.waitForLoadState("networkidle"); // con la página ya lista: un clic antes de tiempo no llega
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  // (la primera vez, el servidor de desarrollo tarda en compilar lo que responde)
  await expect(panel.getByText("Cargando las conexiones…")).toHaveCount(0, { timeout: 60_000 });
  return panel;
}

/**
 * Tras guardar, sin recargar: el panel sigue desplegado. Se entra por el id (la barra pasa sola a la dirección legible), que
 * es justo cuando la respuesta de la acción volvía a montar la página entera y lo dejaba plegado.
 */
async function expectStillOpen(page: Page) {
  const toggle = page
    .getByRole("region", { name: "Conexiones", exact: true })
    .getByRole("button", { name: "Conexiones" });
  await page.waitForLoadState("networkidle");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page).toHaveURL(/\/p\/aldric-iii(-00000106)?$/);
}

/** Aldric III no tiene ninguna conexión que Lyra vea: el panel no se dibuja, igual que en una página que no tiene ninguna. */
async function expectNoPanel(page: Page) {
  await page.goto(ALDRIC_PAGE);
  await expect(page.getByRole("heading", { name: "Aldric III", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("region", { name: "Conexiones", exact: true })).toHaveCount(0);
}

/** Borra desde el panel de Aldric III todas las conexiones manuales de estas pruebas («E2E-…»). */
async function purge(browser: Browser) {
  const gm = await watched(browser, GM);
  const { page } = gm;
  await page.goto(ALDRIC_PAGE);
  const panel = await openPanel(page);
  await expect(panel.getByRole("button", { name: "Agregar conexión" })).toBeVisible();
  const rows = () => panel.getByRole("listitem").filter({ hasText: "E2E-" });
  for (let guard = 0; guard < 10 && (await rows().count()) > 0; guard++) {
    const before = await rows().count();
    await rows().first().getByRole("button", { name: "Editar" }).click();
    await panel.getByRole("button", { name: "Borrar", exact: true }).click();
    await panel.getByRole("button", { name: "Sí, borrar" }).click();
    await expect(panel.getByRole("complementary", { name: "Editar conexión" })).toHaveCount(0);
    // la lista se vuelve a pedir: sin esperar se podría pulsar la fila recién borrada
    await expect(rows()).toHaveCount(before - 1);
    await expectStillOpen(page);
  }
  await expect(rows()).toHaveCount(0);
  await page.context().close();
}

test.beforeEach(async ({ browser }) => purge(browser));
test.afterEach(async ({ browser }) => purge(browser));

/** Crea desde el panel de Aldric III una conexión hacia otra página y devuelve el panel de la página. */
async function addFromPanel(page: Page, otherTitle: string, label: string) {
  await page.goto(ALDRIC_PAGE);
  const panel = await openPanel(page);
  await panel.getByRole("button", { name: "Agregar conexión" }).click();
  await panel.getByRole("searchbox", { name: "Buscar una página" }).fill(otherTitle);
  await panel
    .getByRole("list", { name: "Páginas encontradas" })
    .getByRole("button", { name: otherTitle, exact: true })
    .click();
  const form = panel.getByRole("complementary", { name: "Nueva conexión" });
  await expect(form).toContainText(`Aldric III → ${otherTitle}`);
  await form.getByLabel("Etiqueta").fill(label);
  await form.getByRole("button", { name: "Crear conexión" }).click();
  await expect(form).toHaveCount(0);
  const row = panel.getByRole("listitem").filter({ hasText: label });
  await expect(row).toHaveCount(1);
  await expectStillOpen(page);
  return { panel, row };
}

test("el GM agrega, edita y borra una conexión desde el panel «Conexiones» de una página", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const gm = await watched(browser, GM);
  const { page } = gm;

  const { panel, row } = await addFromPanel(page, "Puerto Niebla", "E2E-panel");
  await expect(row).toContainText("Puerto Niebla");
  await expect(row).toContainText("oculta"); // nace oculta: solo la ve el GM

  // Editar: cambia la etiqueta
  await row.getByRole("button", { name: "Editar" }).click();
  const form = panel.getByRole("complementary", { name: "Editar conexión" });
  await form.getByLabel("Etiqueta").fill("E2E-panel-editada");
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(form).toHaveCount(0);
  const edited = panel.getByRole("listitem").filter({ hasText: "E2E-panel-editada" });
  await expect(edited).toHaveCount(1);
  await expectStillOpen(page);
  await expect(panel.getByRole("listitem").filter({ hasText: /E2E-panel(?!-)/ })).toHaveCount(0);

  // Borrar: pide confirmación y se va de la lista
  await edited.getByRole("button", { name: "Editar" }).click();
  await panel.getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(panel.getByRole("alertdialog")).toContainText("No se puede deshacer");
  await panel.getByRole("button", { name: "Sí, borrar" }).click();
  await expect(panel.getByRole("complementary", { name: "Editar conexión" })).toHaveCount(0);
  await expect(panel.getByRole("listitem").filter({ hasText: "E2E-" })).toHaveCount(0);
  await expectStillOpen(page);

  await page.context().close();
});

test("el GM conecta dos páginas arrastrando en el modo «Conectar»", async ({ browser }) => {
  test.setTimeout(180_000);
  const { page } = await watched(browser, GM);
  await page.goto(FOCUS);
  const canvas = await readyCanvas(page);
  await expect(canvas).toHaveAttribute("data-graph-nodes", "2");
  const before = Number(await canvas.getAttribute("data-graph-edges"));
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const positions = await positionsOf(canvas);
  const aldric = positions[ALDRIC]!;
  const vesna = positions[VESNA]!;

  await page.getByRole("button", { name: "Conectar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Conectar", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await drag(page, [box.x + aldric[0], box.y + aldric[1]], [box.x + vesna[0], box.y + vesna[1]]);

  const form = page.getByRole("complementary", { name: "Nueva conexión" });
  await expect(form).toContainText("Aldric III → Capitana Vesna");
  await form.getByLabel("Etiqueta").fill("E2E-arrastre");
  await form.getByRole("button", { name: "Crear conexión" }).click();
  await expect(form).toHaveCount(0);
  await expect(canvas).toHaveAttribute("data-graph-edges", String(before + 1), {
    timeout: 30_000,
  });

  // Y aparece en la lista, con su etiqueta
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  await expect(
    page
      .getByRole("table", { name: "Conexiones entre páginas" })
      .getByRole("row")
      .filter({ hasText: "E2E-arrastre" }),
  ).toHaveCount(1);
  await page.context().close();
});

test("el GM fija un nodo arrastrándolo y lo suelta con «Soltar»", async ({ browser }) => {
  test.setTimeout(180_000);
  const { page } = await watched(browser, GM);
  await page.goto(FOCUS);
  const canvas = await readyCanvas(page);
  await expect(canvas).toHaveAttribute("data-graph-nodes", "2");
  expect(await pinnedIds(canvas)).not.toContain(ALDRIC);
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const [x, y] = (await positionsOf(canvas))[ALDRIC]!;

  const saved = page.waitForResponse((response) => response.request().method() === "POST");
  await drag(page, [box.x + x, box.y + y], [box.x + x + 70, box.y + y + 50]);
  await expect.poll(async () => pinnedIds(canvas)).toContain(ALDRIC);
  await saved; // se guarda tras una pausa: recargar antes la perdería

  // Queda guardado: al recargar sigue fijado (y en la misma casilla, aprox.)
  await expect
    .poll(
      async () => {
        await page.reload();
        const again = await readyCanvas(page);
        return pinnedIds(again);
      },
      { timeout: 40_000 },
    )
    .toContain(ALDRIC);
  const reloaded = await readyCanvas(page);
  const [nx, ny] = (await positionsOf(reloaded))[ALDRIC]!;
  // Clic derecho: lo selecciona sin abrir la página (el clic normal la abriría) y ofrece «Soltar»
  const box2 = (await reloaded.boundingBox())!;
  await page.mouse.click(box2.x + nx, box2.y + ny, { button: "right" });
  const unpin = page.getByRole("button", { name: "Soltar Aldric III" });
  await expect(unpin).toBeVisible();
  await unpin.click();
  await expect.poll(async () => pinnedIds(reloaded)).not.toContain(ALDRIC);
  await expect
    .poll(
      async () => {
        await page.reload();
        return pinnedIds(await readyCanvas(page));
      },
      { timeout: 40_000 },
    )
    .not.toContain(ALDRIC);
  await page.context().close();
});

test("«Ver como…» no ofrece herramientas de edición, y Ana tampoco las ve", async ({ browser }) => {
  test.setTimeout(180_000);
  const gm = await watched(browser, GM);
  await playLosLobos(gm.page);
  // Control: el GM sí las tiene
  await gm.page.goto(GRAPH);
  await readyCanvas(gm.page);
  await expect(gm.page.getByRole("button", { name: "Conectar", exact: true })).toBeVisible();
  await expect(gm.page.getByRole("button", { name: "Soltar todos" })).toBeVisible();

  // El GM mirando como Lyra: ni «Conectar» ni «Soltar todos», ni «Agregar conexión» en el panel de una página
  await openContext(gm.page, "viewAs");
  const viewAs = gm.page.getByLabel("Ver como", { exact: true });
  const lyra = await viewAs
    .locator("option", { hasText: "Lyra · Los Lobos" })
    .getAttribute("value");
  await Promise.all([
    gm.page.waitForResponse((response) => response.request().method() === "POST"),
    viewAs.selectOption(lyra as string),
  ]);
  await expect(gm.page.getByText("Estás viendo la wiki como")).toBeVisible();
  await gm.page.goto(GRAPH);
  await readyCanvas(gm.page);
  await expect(gm.page.getByRole("button", { name: "Conectar", exact: true })).toHaveCount(0);
  await expect(gm.page.getByRole("button", { name: "Soltar todos" })).toHaveCount(0);
  await expectNoPanel(gm.page);
  await gm.page.goto(VESNA_PAGE);
  const viewPanel = await openPanel(gm.page);
  await expect(viewPanel.getByRole("button", { name: "Agregar conexión" })).toHaveCount(0);
  await expect(viewPanel.getByText("Conexiones manuales")).toHaveCount(0);

  // Ana (jugadora): lo mismo
  const ana = await watched(browser, ANA);
  await ana.page.goto("/w/eldoria");
  await playAsLyra(ana.page);
  await ana.page.goto(GRAPH);
  await readyCanvas(ana.page);
  await expect(ana.page.getByRole("button", { name: "Conectar", exact: true })).toHaveCount(0);
  await expect(ana.page.getByRole("button", { name: "Soltar todos" })).toHaveCount(0);
  await expectNoPanel(ana.page);
  await ana.page.goto(VESNA_PAGE);
  const anaPanel = await openPanel(ana.page);
  await expect(anaPanel.getByRole("button", { name: "Agregar conexión" })).toHaveCount(0);
  await expect(anaPanel.getByText("Conexiones manuales")).toHaveCount(0);

  expect(await ana.leaks()).toEqual([]);
  await gm.page.context().close();
  await ana.page.context().close();
});

test("el GM revela una conexión a Lyra: Ana la ve en la lista y Bruno no", async ({ browser }) => {
  test.setTimeout(240_000);
  const gm = await watched(browser, GM);
  const ana = await watched(browser, ANA);
  const bruno = await watched(browser, BRUNO);
  await ana.page.goto("/w/eldoria");
  await playAsLyra(ana.page);
  await bruno.page.goto("/w/eldoria");
  await playAs(bruno.page, "Tork · Los Lobos");

  const inList = async (page: Page) => {
    await page.goto(GRAPH);
    await readyCanvas(page);
    await page.getByRole("button", { name: "Lista", exact: true }).click();
    const table = page.getByRole("table", { name: "Conexiones entre páginas" });
    await expect(table).toBeVisible();
    return table.getByRole("row").filter({ hasText: "E2E-revelada" });
  };

  // Oculta (nace así): ni Ana ni Bruno la ven, ni a Aldric III
  const { panel, row } = await addFromPanel(gm.page, "Puerto Niebla", "E2E-revelada");
  await expect(await inList(ana.page)).toHaveCount(0);
  await expect(await inList(bruno.page)).toHaveCount(0);

  // El GM la revela a «Lyra · Los Lobos»
  await row.getByRole("button", { name: "Editar" }).click();
  const form = panel.getByRole("complementary", { name: "Editar conexión" });
  await form.getByRole("radio", { name: "Revelar a…" }).check();
  await form.getByRole("checkbox", { name: /Lyra · Los Lobos/ }).check();
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(form).toHaveCount(0);

  // Ana la ve con su etiqueta, entre Aldric III y Puerto Niebla; Bruno, que juega a Tork, no
  const anaRow = await inList(ana.page);
  await expect(anaRow).toHaveCount(1);
  await expect(anaRow).toContainText("Aldric III");
  await expect(anaRow).toContainText("Puerto Niebla");
  await expect(await inList(bruno.page)).toHaveCount(0);

  // Y a Ana ya nada se le pide: sin herramientas de gestión aunque la conexión sea manual
  await expect(ana.page.getByRole("button", { name: "Conectar", exact: true })).toHaveCount(0);

  expect(await bruno.leaks()).toEqual([]);
  expect(await ana.leaks()).toEqual([]);
  await gm.page.context().close();
  await ana.page.context().close();
  await bruno.page.context().close();
});
