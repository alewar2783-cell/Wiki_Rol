import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { openContext, playAs, playAsLyra, playLosLobos, signIn, watchLeaks } from "./helpers";

// El grafo de conexiones (F10a) de punta a punta, con los usuarios del seed. El lienzo se dibuja en <canvas>: no se
// prueba con píxeles sino con lo que el contenedor publica (`data-graph-ready`, `data-graph-nodes`, `data-graph-edges` y,
// con 200 nodos o menos, `data-node-positions`: {id: [x, y]} relativo al contenedor), con la lista accesible y con las
// tarjetas de vista previa.
//
// Lo oculto del seed (ver el final de supabase/seed.sql): Ana nunca debe recibir (ni en la respuesta, ni en el HTML, ni en
// la lista) la mención «Capitana Vesna» → «El traidor CANARIO-…», la relación de las criaturas hacia «Oasis de Sal CANARIO-…»
// ni la mención en un bloque `gm` de «Aldric III» a «Capitana Vesna» (dos páginas visibles, arista oculta).
const GM = "gm@wiki.local";
const ANA = "ana@wiki.local";
const BRUNO = "bruno@wiki.local";

const GRAPH = "/w/eldoria/grafo";
const ID = (suffix: string) => `e1d00000-0000-4000-8000-000000000${suffix}`;
const VESNA = ID("115"); // Capitana Vesna: visible; su grafo local de Ana es ella y Puerto Niebla
const PUERTO_NIEBLA = ID("102");
const ALDRIC = ID("106"); // solo conectado con Vesna por un bloque `gm`
const SOLO_CONEXION = ID("f50"); // visible, pero su única conexión es una manual `gm`: para Ana es una página sin conexiones
const OASIS = ID("104"); // oculto para Ana (solo Arena), con CANARIO- en el título
const TRAIDOR = ID("112"); // oculto (solo GM), con CANARIO- en el título
const VESNA_PAGE = `/w/eldoria/p/${VESNA}`;

// Bruno sí puede recibir los CANARIO de lo suyo: Tork (su página y su diario) y Arena, donde juega Kael («Oasis de Sal»,
// «El abismo»). Aquí se vigila solo lo que es del GM.
const NOT_FOR_BRUNO = [
  "CANARIO-b27d90e5", // El traidor (oculta)
  "CANARIO-1c9e44b0", // carpeta «Secretos»
  "CANARIO-f40a6c13", // papelera
  "CANARIO-7b5d2c90", // criatura oculta del bestiario
  "CANARIO-7e2c94b1", // el bloque `gm` de Aldric III
  "CANARIO-conexion", // las conexiones manuales ocultas (F10b)
];

/** El lienzo que se ve ahora (las pantallas anteriores siguen ocultas en el HTML). */
const canvasOf = (scope: Page | Locator) => scope.locator("[data-graph-ready]:visible");

/** Espera a que el lienzo termine su layout y lo devuelve. */
async function readyCanvas(scope: Page | Locator) {
  const canvas = canvasOf(scope);
  await expect(canvas).toHaveAttribute("data-graph-ready", "true", { timeout: 45_000 });
  return canvas;
}

async function counts(canvas: Locator) {
  return {
    nodes: Number(await canvas.getAttribute("data-graph-nodes")),
    edges: Number(await canvas.getAttribute("data-graph-edges")),
  };
}

async function positionsOf(canvas: Locator): Promise<Record<string, [number, number]>> {
  const raw = await canvas.getAttribute("data-node-positions");
  expect(
    raw,
    "sin data-node-positions: el lienzo aún no terminó o el grafo supera los 200 nodos (si el seed creció, acota ese caso con un foco o una colección)",
  ).not.toBeNull();
  return JSON.parse(raw!);
}

/** Abre el menú de filtros (arriba a la derecha del grafo) y lo devuelve. */
async function openFilters(page: Page) {
  const filters = page.getByRole("group", { name: "Filtros del grafo" });
  if (!(await filters.isVisible()))
    await page.getByRole("button", { name: "Filtros del grafo" }).click();
  await expect(filters).toBeVisible();
  return filters;
}

/** Pasa a la tabla de conexiones («Lista») y la devuelve. */
async function showList(page: Page) {
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  const table = page.getByRole("table", { name: "Conexiones entre páginas" });
  await expect(table).toBeVisible();
  return table;
}

/** Una persona con su propio navegador, vigilada desde el principio (todas las respuestas que reciba). */
async function watched(browser: Browser, email: string, markers?: string[]) {
  const page = await (await browser.newContext()).newPage();
  const leaks = watchLeaks(page, markers);
  await signIn(page, email);
  return { page, leaks };
}

/** Ana juega a Lyra · Los Lobos (en una base limpia puede no tener personaje activo). */
async function openAsLyra(browser: Browser) {
  const ana = await watched(browser, ANA);
  await ana.page.goto("/w/eldoria");
  await playAsLyra(ana.page);
  return ana;
}

/** El GM juega en Los Lobos (en una base limpia no hay partida en curso). */
async function openAsGm(browser: Browser) {
  const gm = await watched(browser, GM);
  await playLosLobos(gm.page);
  return gm;
}

/** Despliega el panel «Conexiones» de la página abierta y devuelve el panel. */
async function openConnections(page: Page) {
  const panel = page.getByRole("region", { name: "Conexiones", exact: true });
  const toggle = panel.getByRole("button", { name: "Conexiones" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false"); // plegado por defecto
  await expect(canvasOf(page)).toHaveCount(0); // y sin cargar Cytoscape
  await page.waitForLoadState("networkidle"); // con la página ya lista: un clic antes de tiempo no llega
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  return panel;
}

test("Ana ve menos que el GM: lo oculto no llega ni al lienzo ni a la lista, y «Ver como» lo iguala", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const ana = await openAsLyra(browser);
  const gm = await openAsGm(browser);

  // Ana: el mundo entero. Sin Aldric III, ni el Oasis, ni El traidor entre sus nodos. (Depende de que el grafo de Ana tenga
  // 200 nodos o menos —hoy 195—: por encima el lienzo no publica `data-node-positions`.)
  await ana.page.goto(GRAPH);
  const anaCanvas = await readyCanvas(ana.page);
  const anaCounts = await counts(anaCanvas);
  expect(anaCounts.nodes).toBeGreaterThan(0);
  const positions = await positionsOf(anaCanvas);
  expect(Object.keys(positions)).toHaveLength(anaCounts.nodes);
  expect(positions).toHaveProperty([VESNA]);
  expect(positions).toHaveProperty([PUERTO_NIEBLA]);
  for (const hidden of [ALDRIC, OASIS, TRAIDOR, SOLO_CONEXION]) {
    expect(positions).not.toHaveProperty([hidden]);
  }

  // …y en la lista, una fila por arista, sin CANARIO- y sin la mención del bloque `gm`
  const anaTable = await showList(ana.page);
  await expect(anaTable.getByRole("row")).toHaveCount(anaCounts.edges + 1); // + la cabecera
  await expect(anaTable).not.toContainText("CANARIO-");
  await expect(anaTable.getByRole("row").filter({ hasText: "Aldric III" })).toHaveCount(0);
  await expect(anaTable.getByRole("row").filter({ hasText: "El traidor" })).toHaveCount(0);
  await expect(anaTable.getByRole("row").filter({ hasText: "Nodo solo-conexion" })).toHaveCount(0);
  // …sí la manual revelada a todos, con su etiqueta
  await expect(
    anaTable
      .getByRole("row")
      .filter({ hasText: "Aliados" })
      .filter({ hasText: "Araña de sangre" })
      .filter({ hasText: "Puerto Niebla" }),
  ).toHaveCount(1);
  await expect(
    anaTable
      .getByRole("row")
      .filter({ hasText: "Capitana Vesna" })
      .filter({ hasText: "Puerto Niebla" })
      .first(),
  ).toBeVisible();
  expect(await ana.page.content()).not.toContain("CANARIO-");

  // El GM: ve más páginas y más conexiones, y la lista trae las ocultas
  await gm.page.goto(GRAPH);
  const gmCanvas = await readyCanvas(gm.page);
  const gmCounts = await counts(gmCanvas);
  expect(gmCounts.nodes).toBeGreaterThan(anaCounts.nodes);
  expect(gmCounts.edges).toBeGreaterThan(anaCounts.edges);
  const gmTable = await showList(gm.page);
  // …incluidas las manuales ocultas y la página que solo ellas conectan
  await expect(
    gmTable
      .getByRole("row")
      .filter({ hasText: "CANARIO-conexion-oculta" })
      .filter({ hasText: "Puerto Niebla" })
      .filter({ hasText: "Araña de pantano" }),
  ).toHaveCount(1);
  await expect(
    gmTable
      .getByRole("row")
      .filter({ hasText: "CANARIO-conexion-huerfana" })
      .filter({ hasText: "Nodo solo-conexion" }),
  ).toHaveCount(1);
  await expect(
    gmTable
      .getByRole("row")
      .filter({ hasText: "Aldric III" })
      .filter({ hasText: "Capitana Vesna" })
      .filter({ hasText: "Mención" }),
  ).toHaveCount(1);
  await expect(
    gmTable
      .getByRole("row")
      .filter({ hasText: "Capitana Vesna" })
      .filter({ hasText: "CANARIO-b27d90e5" })
      .filter({ hasText: "Mención" }),
  ).toHaveCount(1);
  await expect(
    gmTable
      .getByRole("row")
      .filter({ hasText: "CANARIO-5d1f0c2e" })
      .filter({ hasText: "Relación" })
      .first(),
  ).toBeVisible();

  // «Ver como…» (el GM mirando como Lyra · Los Lobos) ve exactamente lo de Ana
  const viewer = await browser.newContext();
  const asLyra = await viewer.newPage();
  await signIn(asLyra, GM);
  await playLosLobos(asLyra);
  await openContext(asLyra, "viewAs");
  const viewAs = asLyra.getByLabel("Ver como");
  const lyra = await viewAs
    .locator("option", { hasText: "Lyra · Los Lobos" })
    .getAttribute("value");
  await Promise.all([
    asLyra.waitForResponse((response) => response.request().method() === "POST"),
    viewAs.selectOption(lyra as string),
  ]);
  await expect(asLyra.getByText("Estás viendo la wiki como")).toBeVisible();
  // Desde aquí todo llega ya filtrado como a Lyra. (El selector «Ver como» del propio GM sí nombra a todos los
  // personajes, también a «CANARIO-sin-jugador»: por eso se vigila cada secreto y no el prefijo.)
  const asLyraLeaks = watchLeaks(asLyra, [
    ...NOT_FOR_BRUNO,
    "CANARIO-5d1f0c2e", // Oasis de Sal (Arena)
    "CANARIO-8a3b71d4", // La deuda de Tork
  ]);
  await asLyra.goto(GRAPH);
  const asLyraCanvas = await readyCanvas(asLyra);
  expect(await counts(asLyraCanvas)).toEqual(anaCounts);
  const asLyraTable = await showList(asLyra);
  await expect(asLyraTable.getByRole("row")).toHaveCount(anaCounts.edges + 1);
  await expect(asLyraTable).not.toContainText("CANARIO-");
  expect(await asLyraLeaks()).toEqual([]);

  // El detector funciona: al GM sí le llegan los CANARIO; a Ana, ninguno
  expect((await gm.leaks()).length).toBeGreaterThan(0);
  expect(await ana.leaks()).toEqual([]);
  await viewer.close();
  await ana.page.context().close();
  await gm.page.context().close();
});

test("Bruno ve su parte del grafo (también Arena, donde juega Kael), pero nada del GM", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  // (Bruno sí puede recibir los CANARIO de Tork: aquí se vigila el resto)
  const bruno = await watched(browser, BRUNO, NOT_FOR_BRUNO);
  await bruno.page.goto("/w/eldoria");
  await playAs(bruno.page, "Tork · Los Lobos");

  // El mundo entero, con las páginas sin conexiones, y la lista
  await bruno.page.goto(`${GRAPH}?huerfanas=1`);
  const canvas = await readyCanvas(bruno.page);
  expect((await counts(canvas)).nodes).toBeGreaterThan(0);
  const table = await showList(bruno.page);
  await expect(
    table
      .getByRole("row")
      .filter({ hasText: "Capitana Vesna" })
      .filter({ hasText: "Puerto Niebla" })
      .first(),
  ).toBeVisible();
  await expect(table.getByRole("row").filter({ hasText: "Aldric III" })).toHaveCount(0);
  // El Oasis de Sal es de Arena: Bruno lo ve (juega a Kael) aunque ahora juegue a Tork; Ana no
  await expect(table.getByRole("row").filter({ hasText: "Oasis de Sal" }).first()).toBeVisible();
  await expect(table.getByRole("row").filter({ hasText: "El traidor" })).toHaveCount(0);

  // El panel de la Capitana Vesna: su diario (con un bloque privado que la menciona) no forma parte del grafo
  await bruno.page.goto(VESNA_PAGE);
  const panel = await openConnections(bruno.page);
  const local = await readyCanvas(panel);
  expect((await counts(local)).nodes).toBe(2); // ella y Puerto Niebla

  expect(await bruno.leaks()).toEqual([]);
  await bruno.page.context().close();
});

test("el filtro por colección, las páginas sin conexiones y los avisos de vacío", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const ana = await openAsLyra(browser);
  const { page } = ana;
  await page.goto(GRAPH);
  const world = await readyCanvas(page);
  const worldCounts = await counts(world);

  // Relaciones y menciones se pueden apagar: sin relaciones solo quedan las dos menciones entre Vesna y Puerto Niebla y
  // la conexión manual «Aliados» (revelada a todos en el seed; las manuales ocultas no le llegan a Ana)
  const toolbar = await openFilters(page);
  const relations = page.getByRole("checkbox", { name: "Relaciones" });
  await relations.uncheck();
  await expect(world).toHaveAttribute("data-graph-edges", "3");
  await readyCanvas(page);
  await relations.check();
  await expect(world).toHaveAttribute("data-graph-edges", String(worldCounts.edges));
  await readyCanvas(page);

  // Regresión: apagar y volver a encender SIN esperar entre un cambio y otro (el layout animado quedaba a medias y
  // `data-graph-ready` se quedaba en «false» para siempre)
  await relations.uncheck();
  await relations.check();
  await expect(world).toHaveAttribute("data-graph-edges", String(worldCounts.edges));
  await readyCanvas(page);

  // Elegir el Bestiario: sus criaturas no se enlazan entre sí, así que sin «páginas sin conexiones» no queda nada
  const chip = toolbar.getByRole("link", { name: /^Bestiario/ });
  const bestiary = Number((await chip.textContent())!.match(/(\d+)\s*$/)![1]);
  expect(bestiary).toBeGreaterThan(300);
  await chip.click();
  await expect(page).toHaveURL(/[?&]c=/);
  await expect(page.getByText("No hay nada que mostrar todavía", { exact: false })).toBeVisible();
  await expect(canvasOf(page)).toHaveCount(0);

  // Con las huérfanas aparecen todas sus páginas (y solo esas)
  await page.getByRole("link", { name: "Mostrar páginas sin conexiones" }).click();
  await expect(page).toHaveURL(/huerfanas=1/);
  const collection = canvasOf(page);
  await expect(collection).toHaveAttribute("data-graph-nodes", String(bestiary), {
    timeout: 45_000,
  });
  await readyCanvas(page);
  expect((await counts(collection)).edges).toBe(0);

  // El mundo entero con el Bestiario sigue por debajo del tope: se dibuja y no avisa de que es demasiado grande
  await toolbar.getByRole("link", { name: "Todas" }).click();
  await expect(page).not.toHaveURL(/[?&]c=/);
  await expect(canvasOf(page)).not.toHaveAttribute("data-graph-nodes", String(bestiary), {
    timeout: 45_000,
  });
  const everything = await readyCanvas(page);
  expect((await counts(everything)).nodes).toBeGreaterThan(bestiary);
  await expect(page.getByText("demasiado grande", { exact: false })).toHaveCount(0);

  // Una colección que no existe (o que Ana no ve): el aviso de «vacío», sin lienzo
  await page.goto(`${GRAPH}?c=e1d00000-0000-4000-8000-000000000999`);
  await expect(page.getByText("No hay nada que mostrar todavía", { exact: false })).toBeVisible();
  await expect(canvasOf(page)).toHaveCount(0);

  expect(await ana.leaks()).toEqual([]);
  await page.context().close();
});

test("el panel «Conexiones» de la Capitana Vesna: 1 salto, 2 saltos y «Ver en el grafo»", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const ana = await openAsLyra(browser);
  const gm = await openAsGm(browser);
  const { page } = ana;

  await page.goto(VESNA_PAGE);
  const panel = await openConnections(page);
  const oneHop = panel.getByRole("button", { name: "1 salto", exact: true });
  const twoHops = panel.getByRole("button", { name: "2 saltos", exact: true });
  await expect(oneHop).toHaveAttribute("aria-pressed", "true");
  const local = await readyCanvas(panel);
  // Ella y Puerto Niebla (se mencionan entre sí): ni Aldric III ni El traidor, que solo ve el GM
  expect(await counts(local)).toEqual({ nodes: 2, edges: 2 });

  // 2 saltos: llegan las criaturas del Bestiario que viven en Puerto Niebla
  await twoHops.click();
  await expect(twoHops).toHaveAttribute("aria-pressed", "true");
  await expect(local).toHaveAttribute("data-graph-nodes", /^(?!2$)\d+$/, { timeout: 30_000 });
  await readyCanvas(panel);
  const twoHopsCounts = await counts(local);
  expect(twoHopsCounts.nodes).toBeGreaterThan(2);

  // «Ver en el grafo» abre la pantalla con el foco y los saltos
  const seeInGraph = panel.getByRole("link", { name: /Ver en el grafo/ });
  await expect(seeInGraph).toHaveAttribute("href", `/w/eldoria/grafo?foco=${VESNA}&saltos=2`);
  await seeInGraph.click();
  await page.waitForURL(`**/w/eldoria/grafo?foco=${VESNA}&saltos=2`);
  const screen = await readyCanvas(page);
  expect(await counts(screen)).toEqual(twoHopsCounts);
  await expect((await openFilters(page)).getByRole("link", { name: "2 saltos" })).toHaveAttribute(
    "aria-current",
    "true",
  );

  // El GM, en el mismo panel, ve también lo que a Ana no le llega: Aldric III (bloque `gm`) y El traidor (oculta)
  await gm.page.goto(VESNA_PAGE);
  const gmPanel = await openConnections(gm.page);
  const gmLocal = await readyCanvas(gmPanel);
  expect(await counts(gmLocal)).toEqual({ nodes: 4, edges: 4 }); // ella, Puerto Niebla, Aldric III y El traidor
  const gmPositions = await positionsOf(gmLocal);
  for (const visible of [VESNA, PUERTO_NIEBLA, ALDRIC, TRAIDOR]) {
    expect(gmPositions).toHaveProperty([visible]);
  }

  expect(await ana.leaks()).toEqual([]);
  await ana.page.context().close();
  await gm.page.context().close();
});

test("una página oculta o que no existe como foco: el mismo aviso, sin ningún título", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const ana = await openAsLyra(browser);
  const gm = await openAsGm(browser);
  const { page } = ana;
  const notice = "No encontramos esa página, o no tenés acceso a ella.";

  for (const focus of [TRAIDOR, OASIS, "e1d00000-0000-4000-8000-000000000999"]) {
    await page.goto(`${GRAPH}?foco=${focus}`);
    await expect(page.getByText(notice).first(), focus).toBeVisible();
    await expect(canvasOf(page), focus).toHaveCount(0);
    expect(await page.content(), focus).not.toMatch(/traidor|Oasis de Sal|CANARIO-/i);
  }

  // Control: el GM sí abre el grafo de esa misma página
  await gm.page.goto(`${GRAPH}?foco=${TRAIDOR}`);
  const gmCanvas = await readyCanvas(gm.page);
  expect((await counts(gmCanvas)).nodes).toBeGreaterThan(1);
  await expect(gm.page.getByText(notice)).toHaveCount(0);

  expect(await ana.leaks()).toEqual([]);
  await page.context().close();
  await gm.page.context().close();
});

test("escritorio: el ratón muestra la vista previa, el clic abre la página y «Atrás» redibuja el grafo", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const ana = await openAsLyra(browser);
  const { page } = ana;

  /** Pasa el ratón por el nodo de Puerto Niebla y espera su tarjeta. */
  async function hoverPuerto() {
    const canvas = await readyCanvas(page);
    await expect(canvas).toHaveAttribute("data-graph-nodes", "2");
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    const [x, y] = (await positionsOf(canvas))[PUERTO_NIEBLA]!;
    await page.mouse.move(box.x + 4, box.y + 4); // fuera de cualquier nodo
    await page.mouse.move(box.x + x - 6, box.y + y - 6);
    await page.mouse.move(box.x + x, box.y + y, { steps: 4 });
    const card = page.getByRole("tooltip").filter({ hasText: "Puerto Niebla" });
    await expect(card).toBeVisible({ timeout: 10_000 });
    return { box, x, y };
  }

  await page.goto(`${GRAPH}?foco=${VESNA}`);
  const first = await hoverPuerto();
  await expect(page.getByRole("tooltip")).toContainText("Lugares"); // la ruta de la página

  // El clic abre la página
  await page.mouse.click(first.box.x + first.x, first.box.y + first.y);
  await page.waitForURL(/\/p\/(puerto-niebla|.*00000102)$/);
  await expect(page.locator("h1").filter({ visible: true })).toHaveText("Puerto Niebla");

  // «Atrás»: el lienzo vuelve a estar listo y a responder (Next deja la pantalla oculta, no la recarga)
  await page.goBack();
  await page.waitForURL(/\/grafo\?foco=/);
  await hoverPuerto();

  expect(await ana.leaks()).toEqual([]);
  await page.context().close();
});

test("móvil: tocar un nodo abre la tarjeta con «Abrir página» y NO navega; el botón sí", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
  });
  const phone = await context.newPage();
  const leaks = watchLeaks(phone);
  await signIn(phone, ANA);
  await phone.goto("/w/eldoria");
  await playAsLyra(phone);

  await phone.goto(`${GRAPH}?foco=${VESNA}`);
  const canvas = await readyCanvas(phone);
  await expect(canvas).toHaveAttribute("data-graph-nodes", "2");
  expect(await phone.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const [x, y] = (await positionsOf(canvas))[PUERTO_NIEBLA]!;
  await phone.touchscreen.tap(box.x + x, box.y + y);

  const card = phone.getByRole("dialog", { name: "Vista previa de la página" });
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(card).toContainText("Puerto Niebla");
  await expect(phone).toHaveURL(new RegExp(`/grafo\\?foco=${VESNA}$`)); // el toque no navegó

  await card.getByRole("link", { name: "Abrir página", exact: true }).tap();
  await phone.waitForURL(/\/p\/(puerto-niebla|.*00000102)$/);
  await expect(phone.locator("h1").filter({ visible: true })).toHaveText("Puerto Niebla");

  expect(await leaks()).toEqual([]);
  await context.close();
});

test("las físicas: arrastrar una página mueve a las que tiene conectadas, y se pueden apagar", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const ana = await openAsLyra(browser);
  const { page } = ana;
  await page.goto(`${GRAPH}?foco=${VESNA}`);
  const canvas = await readyCanvas(page);

  /** Arrastra a la Capitana Vesna y dice cuánto se movió Puerto Niebla. */
  const dragVesna = async () => {
    const before = await positionsOf(canvas);
    const box = (await canvas.boundingBox())!;
    const [x, y] = before[VESNA]!;
    await page.mouse.move(box.x + x, box.y + y);
    await page.mouse.down();
    await page.mouse.move(box.x + x + 60, box.y + y + 60, { steps: 10 });
    await page.waitForTimeout(400); // unos cuadros de movimiento
    const after = await positionsOf(canvas);
    await page.mouse.up();
    const [ax, ay] = before[PUERTO_NIEBLA]!;
    const [bx, by] = after[PUERTO_NIEBLA]!;
    return Math.hypot(ax - bx, ay - by);
  };
  expect(await dragVesna()).toBeGreaterThan(5);

  await page.reload();
  await readyCanvas(page);
  await openFilters(page);
  await page.getByRole("checkbox", { name: "Físicas" }).uncheck();
  await page.keyboard.press("Escape");
  expect(await dragVesna()).toBeLessThan(2);

  // Lo elegido se recuerda en este navegador
  await page.reload();
  await readyCanvas(page);
  await openFilters(page);
  await expect(page.getByRole("checkbox", { name: "Físicas" })).not.toBeChecked();
  expect(await ana.leaks()).toEqual([]);
  await page.context().close();
});

test("la pantalla Mundo muestra el grafo al pie, con lo que ve cada uno", async ({ browser }) => {
  test.setTimeout(90_000);
  const ana = await openAsLyra(browser);
  const { page } = ana;
  await page.goto("/w/eldoria/mundo");
  await page.waitForLoadState("networkidle"); // la pantalla llega por partes
  const title = page.getByRole("heading", { name: /^Grafo del mundo/ });
  await title.scrollIntoViewIfNeeded();
  const canvas = await readyCanvas(page);
  expect((await counts(canvas)).nodes).toBeGreaterThan(0);
  const filters = await openFilters(page);
  await filters.getByRole("button", { name: /^Bestiario/ }).click();
  await expect(page).toHaveURL(/\/w\/eldoria\/mundo$/); // se filtra ahí mismo
  await expect(filters.getByRole("button", { name: /^Bestiario/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("Escape");
  await title.getByRole("link", { name: "Abrir el grafo en grande" }).click();
  await page.waitForURL("**/grafo");
  expect(await ana.leaks()).toEqual([]);
  await page.context().close();
});
