import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  closeContext,
  closeDice,
  openNow,
  openWikiList,
  createPageFromList,
  openContext,
  openDice,
  openSheet,
  sheetHref,
  signIn,
  watchLeaks,
} from "./helpers";

// Test canario (PERMISSIONS §9.2): el seed esconde textos "CANARIO-…" en todo lo que Ana no
// debe ver. Se navega como Ana y se lee CADA respuesta que le llega; si aparece uno, hay una fuga.

// Páginas del mundo demo que Ana no puede ver: oculta al GM, de Arena, de Tork, carpeta oculta,
// papelera y la sección privada del diario de Tork (F6.1). Abrirlas escribiendo la URL tiene que dar 404 sin filtrar nada.
const HIDDEN_PAGES = ["104", "108", "111", "112", "114", "133"].map(
  (suffix) => `/w/eldoria/p/e1d00000-0000-4000-8000-000000000${suffix}`,
);

// La página de NPC del DoD de la F2 (seed: "Capitana Vesna")
const NPC_PAGE = "/w/eldoria/p/e1d00000-0000-4000-8000-000000000115";
const UNKNOWN = "¡El personaje no sabe esto!";
// F8b: los mapas del seed. El visible tiene un pin a la Capitana Vesna y dos pines a lo que Ana no ve (una página
// oculta y el mapa oculto, que lleva CANARIO-…): le llegan como «???». Abrir el mapa oculto escribiendo la URL da 404.
const VISIBLE_MAP = "/w/eldoria/mapas/e1d00000-0000-4000-8000-000000000e93";
const HIDDEN_MAP = "/w/eldoria/mapas/e1d00000-0000-4000-8000-000000000e90";
// Mazmorras: los jugadores solo ven lo que el GM reveló a su partida («Los Lobos»: la «Cripta de prueba», recortada). El seed
// trae «CANARIO-mazmorra…» en todo lo que no se revela (la mazmorra del canario entera, con su nombre, salas, notas, pin y ficha
// suelta; y las notas, la descripción y las salas ocultas de la Cripta): nada de eso puede llegarle a Ana ni a Bruno, ni en la
// pantalla ni en ninguna respuesta. La dirección de la mazmorra del canario da 404 sin filtrar nada.
const DUNGEONS_LIST = "/w/eldoria/mazmorras";
const SEED_DUNGEON = "/w/eldoria/mazmorras/e1d00000-0000-4000-8000-000000000d80";
// F10b: página visible cuya única conexión es una manual oculta (para Ana y Bruno no es un nodo del grafo)
const SOLO_CONEXION = "e1d00000-0000-4000-8000-000000000f50";
const CANARY_DUNGEON = "/w/eldoria/mazmorras/e1d00000-0000-4000-8000-000000000d90";
// La sección del diario de Tork que Bruno comparte con Lyra, con un bloque privado dentro (F6.2, FP.5)
const TORK_SHARED_ENTRY = "/w/eldoria/p/e1d00000-0000-4000-8000-000000000132";

const tree = (page: Page) => page.getByRole("navigation", { name: "Páginas" });

/** La página abierta. (Next guarda las anteriores ocultas en el HTML para volver rápido.) */
const shown = (page: Page) => page.locator("article").filter({ visible: true });

/** Abre una sección nueva al final del cuaderno y escribe en ella (FP.5). Devuelve la sección. */
async function newSection(page: Page, folderUrl: string, title: string, text: string) {
  await page.goto(folderUrl);
  await page.getByRole("button", { name: "+ Nueva sección" }).click();
  const form = page.getByRole("form", { name: "Nueva sección" });
  await form.getByRole("textbox").fill(title);
  await form.getByRole("button", { name: "Crear" }).click();
  const section = shown(page)
    .locator("section")
    .filter({ visible: true })
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  await expect(section.getByText("Escribes aquí. Se guarda solo.")).toBeVisible();
  await section.locator("[contenteditable=true]").first().click();
  await page.keyboard.type(text);
  await expect(
    page.getByText("Autoguardado", { exact: true }).filter({ visible: true }).first(),
  ).toBeVisible();
  return section;
}

/** El segundo párrafo de una sección pasa a ser privado (⋮⋮ → Privado, F6.2). */
async function makeSecondPrivate(page: Page, section: Locator) {
  await section
    .getByRole("button", { name: "Opciones del bloque (arrastra para mover)" })
    .nth(1)
    .click();
  await page
    .getByRole("menu")
    .getByRole("checkbox", { name: /Privado/ })
    .check();
  await page.mouse.click(700, 700); // fuera del menú (y del cuaderno): se cierra
  await expect(section.getByLabel("Privado: solo lo lees tú y el GM")).toHaveCount(1);
  await expect(
    page.getByText("Autoguardado", { exact: true }).filter({ visible: true }).first(),
  ).toBeVisible();
}

/** Comparte una sección con Tork, el compañero de Lyra (FP.5). */
async function shareWithTork(section: Locator) {
  await section.getByRole("button", { name: "Compartir" }).click();
  const share = section.getByRole("form", { name: "¿Con quién la compartes?" });
  await share.getByLabel(/Tork/).check();
  await share.getByRole("button", { name: "Guardar" }).click();
  await expect(section.getByText("Compartida con Tork")).toBeVisible();
}

/** Elige la participación activa y espera a que el servidor la guarde. */
async function playAs(page: Page, label: string) {
  await openContext(page);
  const select = page.getByLabel("Jugando como");
  if ((await select.locator("option:checked").textContent())?.includes(label)) {
    await closeContext(page);
    return;
  }
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST"),
    select.selectOption({ label }),
  ]);
  await closeContext(page);
}

test("el secreto nunca viaja: Ana no recibe ningún CANARIO", async ({ page }) => {
  test.setTimeout(180_000); // recorre muchas páginas (y el grafo, que carga Cytoscape); en modo desarrollo cada una se compila la 1.ª vez
  const leaksSoFar = watchLeaks(page);
  await signIn(page, "ana@wiki.local");

  await page.goto("/w/eldoria");
  await expect(page.getByRole("heading", { name: "Eldoria", level: 1 })).toBeVisible();
  await playAs(page, "Lyra · Los Lobos"); // punto de partida conocido

  // Recorre todas las páginas que el árbol le muestra
  await openWikiList(page);
  const links = await tree(page).getByRole("link").all();
  const hrefs = await Promise.all(links.map((link) => link.getAttribute("href")));
  const pagePaths = hrefs.filter((href): href is string => !!href?.includes("/p/"));
  expect(pagePaths.length).toBeGreaterThan(5);
  for (const path of pagePaths) {
    await page.goto(path);
    await expect(page.locator("h1").filter({ visible: true }).first()).toBeVisible();
  }

  // La página revelada dentro de la carpeta oculta: ruta con ??? (S-02)
  await openWikiList(page);
  await tree(page).getByRole("link", { name: "Profecía revelada" }).click();
  await expect(page.getByRole("navigation", { name: "Ruta" })).toContainText("???");

  // Con Lyra · Los Lobos activa, lo de "Solo de Ana" lleva el aviso (R-02)…
  await openWikiList(page);
  await tree(page).getByRole("link", { name: "La cueva de Lyra" }).click();
  await expect(shown(page).getByText(UNKNOWN)).toBeVisible();

  // La página de NPC (DoD de la F2): Ana ve las 2 columnas y la "Verdadera lealtad" (revelada a
  // Lyra · Los Lobos); el párrafo que sabe por "Solo de Ana" lleva ⚠. El panel oculto no llega.
  await openWikiList(page);
  await tree(page).getByRole("link", { name: "Capitana Vesna" }).click();
  const infobox = shown(page).getByRole("complementary", { name: "Infobox" });
  const warnings = shown(page).getByLabel(UNKNOWN);
  await expect(page.getByText("Todo el puerto la conoce por su voz de trueno.")).toBeVisible();
  // F3: la mención a Puerto Niebla es un enlace; la de una página oculta, ??? sin enlace (NAV-08)
  const mentionLink = shown(page).locator("a.mention", { hasText: "Puerto Niebla" });
  await expect(mentionLink).toBeVisible();
  await expect(shown(page).locator("[data-mention-hidden]")).toHaveText("???");
  // F3.3: solo el backlink de Puerto Niebla (el párrafo oculto de Aldric III no aparece)…
  const backlinks = shown(page).getByRole("region", { name: "Páginas que mencionan esto" });
  await expect(backlinks.getByRole("link")).toHaveText(["Puerto Niebla"]);
  // …y la tarjeta de vista previa al pasar el ratón por la mención
  await mentionLink.hover();
  await expect(page.getByRole("dialog", { name: "Puerto Niebla" })).toContainText("Lugares");
  await page.keyboard.press("Escape");
  await expect(page.getByText("Apariencia", { exact: true })).toBeVisible();
  await expect(page.getByText("Lo que se rumorea", { exact: true })).toBeVisible();
  await expect(page.getByText("Lyra la vio salir de la cueva")).toBeVisible();
  await expect(infobox.getByText("Verdadera lealtad")).toBeVisible();
  await expect(infobox.getByText("Sirve en secreto a la Resistencia del Norte")).toBeVisible();
  await expect(infobox.getByText("Nombre real")).toBeVisible(); // la fila sí; su valor, no
  await expect(page.getByText("Trasfondo oscuro")).toHaveCount(0);
  await expect(warnings).toHaveCount(1); // solo el párrafo de "Solo de Ana"
  await expect(infobox.getByLabel(UNKNOWN)).toHaveCount(0);

  // …y al cambiar a Lyra · Solo de Ana, el aviso pasa a lo de Los Lobos
  await playAs(page, "Lyra · Solo de Ana");
  await openWikiList(page);
  await tree(page).getByRole("link", { name: "Fortaleza de Hierro" }).click();
  await expect(shown(page).getByText(UNKNOWN)).toBeVisible();
  await openWikiList(page);
  await tree(page).getByRole("link", { name: "Capitana Vesna" }).click();
  await expect(shown(page).locator("h1")).toHaveText("Capitana Vesna");
  await expect(
    infobox.locator("dt", { hasText: "Verdadera lealtad" }).getByLabel(UNKNOWN),
  ).toHaveCount(1);
  await expect(warnings).toHaveCount(1); // ahora es la lealtad, no el párrafo
  await playAs(page, "Lyra · Los Lobos"); // deja la base como estaba

  // F4: el bestiario (colección) en tabla: Ana recibe 288 de 300 criaturas + las 20 de la expansión
  // "Magia oscura" (activa en Los Lobos), pero no la de "El abismo" (solo Arena), sin la columna
  // oculta; la criatura con la celda "Notas" oculta y la relación a una página de Arena (???)
  await openWikiList(page);
  await tree(page).getByRole("link", { name: "Bestiario" }).click();
  const table = shown(page).getByRole("table", { name: "Bestiario" });
  await expect(shown(page).getByText("308 entradas")).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveText([
    "Nombre",
    "Tipo",
    "Nivel",
    "Hábitat",
    "Peligrosa",
    "Aparece en",
    "Notas",
    "Corrupción", // columna de la expansión Magia oscura
  ]);
  await shown(page)
    .getByRole("textbox", { name: "Buscar en la colección…" })
    .fill("grifo de las cenizas");
  await expect(table.getByRole("row")).toHaveCount(2); // cabecera + la criatura
  await expect(table.getByText("???")).toBeVisible(); // aparece en el Oasis de Sal (Arena)
  await table.getByRole("link", { name: "Grifo de las cenizas" }).click();
  await expect(shown(page).locator("h1")).toHaveText("Grifo de las cenizas");
  await openWikiList(page);
  await tree(page).getByRole("link", { name: "Bestiario" }).click();
  await shown(page).getByRole("textbox", { name: "Buscar en la colección…" }).fill("lobo de hielo");
  await table.getByRole("link", { name: "Lobo de hielo" }).click();
  await expect(shown(page).getByRole("complementary", { name: "Infobox" })).toContainText("Notas");
  // F4.3: vistas guardadas (la de "Notas del GM" llega sin su filtro secreto) y galería
  await openWikiList(page);
  await tree(page).getByRole("link", { name: "Bestiario" }).click();
  // (Next conserva el estado de la página al volver: se vacía la búsqueda de antes)
  await shown(page).getByRole("textbox", { name: "Buscar en la colección…" }).fill("");
  const views = shown(page).getByRole("tablist", { name: "Vistas" });
  await expect(views.getByRole("tab")).toHaveText([
    "Todas",
    "Dragones",
    "Criaturas del puerto",
    "Notas del GM",
  ]);
  await views.getByRole("tab", { name: "Dragones" }).click();
  await expect(shown(page).getByText("30 de 308")).toBeVisible();
  await expect(shown(page).getByRole("link", { name: "Hidra de cristal" })).toBeVisible();
  await views.getByRole("tab", { name: "Notas del GM" }).click();
  await expect(shown(page).getByText("308 entradas")).toBeVisible(); // sin el filtro oculto
  // F4.5: una criatura de la expansión lleva su insignia; con Lyra · Solo de Ana (partida sin la
  // expansión) se ve con el aviso "¡El personaje no sabe esto!"
  await views.getByRole("tab", { name: "Todas" }).click();
  await shown(page).getByRole("textbox", { name: "Buscar en la colección…" }).fill("liche");
  await shown(page).getByRole("link", { name: "Liche del eclipse" }).click();
  await expect(shown(page).getByTitle("De la expansión «Magia oscura»")).toBeVisible();
  await playAs(page, "Lyra · Solo de Ana");
  await expect(shown(page).getByText(UNKNOWN)).toBeVisible();
  await playAs(page, "Lyra · Los Lobos");

  // F4.6: lore de campaña: "Rumores de la guerra" lleva la insignia de su campaña
  await openWikiList(page);
  await tree(page).getByRole("link", { name: "Rumores de la guerra" }).click();
  await expect(shown(page).getByText("Lore de la campaña La guerra del norte")).toBeVisible();

  // F4.3: la tabla incrustada en Puerto Niebla (bloque "vista de colección")
  await openWikiList(page);
  await tree(page).getByRole("link", { name: "Puerto Niebla" }).click();
  await expect(shown(page).getByRole("table", { name: "Bestiario" })).toBeVisible();
  await expect(shown(page).getByText(/^\d+ de 308$/)).toBeVisible();

  // F5.2: la ficha de Lyra. Las fórmulas se calculan con lo que Ana ve; la que usa la "Corrupción"
  // oculta sale con 🔒, sin su valor ni su nombre (lleva CANARIO-…)
  await openSheet(page, "Lyra");
  await page.waitForURL("**/fichas/**");
  await expect(page.locator('[data-live-sheet="on"]')).toBeAttached({ timeout: 15_000 });
  await openNow(page);
  const stat = (label: string) => page.getByLabel(label, { exact: true }).filter({ visible: true });
  const resources = page.getByRole("region", { name: "Recursos" });
  await expect(stat("STR")).toHaveValue("16");
  await expect(stat("Mod. STR")).toHaveValue("3");
  const life = resources.getByRole("textbox", { name: "Vida", exact: true });
  await expect(life).toHaveValue("9");
  await expect(
    page
      .getByRole("region", { name: "Atributos" })
      .getByLabel("Depende de un valor que no puedes ver"),
  ).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Envenenado" })).toBeChecked();
  await expect(page.getByText("Corrupción").filter({ visible: true })).toHaveCount(0);
  // F5.5: es la ficha de partida de Lyra en Los Lobos: Ana puede usarla (no la Corrupción oculta)
  await resources.getByRole("button", { name: "Restar a Vida" }).click();
  await expect(life).toHaveValue("8");
  await resources.getByRole("button", { name: "Sumar a Vida" }).click();
  await expect(life).toHaveValue("9");
  await expect(page.locator('[data-sheet-saving="no"]')).toBeAttached();
  // F5.3: el botón de tirada del texto tira con sus variables (1d20 + Nivel 3 + Mod. 3) en el
  // servidor; en el registro, la tirada secreta del GM llega sin nada ("El GM tiró en secreto")
  await page
    .getByRole("navigation", { name: "Apartados" })
    .getByRole("button", { name: "Wiki" })
    .filter({ visible: true })
    .click();
  // (la página de la ficha ya no sale en el árbol de la Wiki: se abre con la búsqueda)
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog", { name: "Buscar en el mundo" })).toBeVisible({
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page
    .getByRole("dialog", { name: "Buscar en el mundo" })
    .getByRole("combobox")
    .fill("ficha de lyra");
  await page
    .getByRole("dialog", { name: "Buscar en el mundo" })
    .getByRole("option")
    .first()
    .click();
  await shown(page)
    .getByRole("button", { name: "Ataque con espada: 1d20 + @nivel + @mod_fuerza" })
    .click();
  const dice = page.getByRole("complementary", { name: "Dados" });
  const result = dice.getByRole("status");
  await expect(result).toContainText("Ataque con espada");
  const total = Number(await result.locator("strong").first().textContent());
  expect(total).toBeGreaterThanOrEqual(7);
  expect(total).toBeLessThanOrEqual(26);
  const log = dice.getByRole("region", { name: "Registro de la partida" });
  // (.first(): en la base local se acumulan las tiradas secretas de otras ejecuciones)
  await expect(log.getByText("El GM tiró en secreto").first()).toBeVisible();
  await expect(log.getByText("Romper la puerta")).toBeVisible();
  // (la fórmula resuelta va en el detalle plegado de la tirada: alcanza con que esté en la página)
  await expect(log.getByText("1d20 + @nivel + @mod_fuerza → 1d20 + 3 + 3").first()).toBeAttached();
  // F5.4: el registro va agrupado por sesión. F5.6: sin sesión en curso, la tirada de Ana abre
  // una sesión automática ("Sesión 2: Sin registrar")
  await expect(log.getByRole("region", { name: "Sesión 1: El camino al norte" })).toContainText(
    "Romper la puerta",
  );
  await expect(log.getByRole("region", { name: /Sesión 2: Sin registrar/ })).toContainText(
    "Ataque con espada",
  );
  await expect(dice.getByRole("button", { name: "Iniciar sesión" })).toHaveCount(0);
  await expect(dice.getByText("Borrar estas tiradas")).toHaveCount(0);
  await closeDice(dice);
  // Las sesiones se ven en el inicio del mundo; el resumen revelado tiene enlace, la carpeta oculta no sale
  await page.goto("/w/eldoria");
  const sessions = page
    .getByRole("region", { name: "Sesiones" })
    .getByRole("listitem")
    .filter({ hasText: "Sesión 1: El camino al norte" });
  await expect(sessions).toHaveCount(1);
  await expect(sessions.getByRole("link", { name: "Resumen" })).toBeVisible();
  await openWikiList(page);
  await expect(tree(page)).not.toContainText("Sesiones · Los Lobos");

  // F6.2/FP.5: la sección que Bruno comparte con Lyra tiene un bloque privado (solo Bruno y el
  // GM) que menciona a la Capitana Vesna: ni el bloque ni su backlink (página de NPC) le llegan
  await page.goto(TORK_SHARED_ENTRY);
  await expect(shown(page).getByText("Rompí la puerta de un golpe.")).toBeVisible();
  await expect(shown(page).getByText("me reconoció")).toHaveCount(0);

  // F3.4: la búsqueda (Ctrl+K) encuentra lo que Ana ve y nada de lo oculto
  const search = page.getByRole("dialog", { name: "Buscar en el mundo" });
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(search).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20000 });
  const searchBox = search.getByRole("combobox");
  await searchBox.fill("vesna");
  await expect(search.getByRole("option").first()).toContainText("Capitana Vesna");
  // canario, título de una página oculta, panel oculto, página de Tork, valor oculto y criatura
  // oculta del bestiario ("trasfondo" a secas encontraría "Trasgo…" por parecido de letras)
  // y el bloque privado del diario de Tork
  for (const text of [
    "canario",
    "traidor",
    "trasfondo oscuro",
    "deuda",
    "draskova",
    "devorador",
    "reconocio",
  ]) {
    await searchBox.fill(text);
    await expect(search.getByText("No hay nada con ese texto que puedas ver."), text).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);

  // F6.3: sus solicitudes (la de Bruno del seed, con CANARIO-…, no le llega). F6.5: la que pidió
  // desde el ??? de la Capitana Vesna sale como ???, rechazada, con la respuesta del GM
  await page.goto("/w/eldoria/solicitudes");
  await expect(page.getByRole("heading", { name: "Mis solicitudes", level: 1 })).toBeVisible();
  const fromUnknown = page.getByRole("listitem").filter({ hasText: "Lyra vio a Vesna hablar" });
  await expect(fromUnknown).toContainText("Rechazada");
  await expect(fromUnknown).toContainText("La han visto hablando con ??? en el muelle.");
  await expect(fromUnknown).toContainText("Estaba demasiado lejos");

  // F6.6: la campana dice «Tu solicitud sobre «???» fue rechazada» y no muestra la "nueva
  // información" de una página que ya no ve (su título lleva CANARIO-…)
  await page.getByRole("button", { name: /^Avisos/ }).click();
  const bell = page.getByRole("dialog", { name: "Avisos" });
  await expect(bell.getByText("Tu solicitud sobre «???» fue rechazada").first()).toBeVisible();
  await expect(bell.getByText(/Nueva información en «El traidor/)).toHaveCount(0);
  await page.keyboard.press("Escape");

  // F8b: la lista de mapas solo trae el visible y el mapa deja los pines ocultos como «???», sin destino
  await page.goto("/w/eldoria/mapas");
  await expect(page.getByRole("heading", { name: "Mapas", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mapa de Eldoria" })).toBeVisible();
  await page.goto(VISIBLE_MAP);
  await expect(page.getByRole("region", { name: "Mapa: Mapa de Eldoria" })).toBeVisible();
  await expect(page.locator(".wiki-map-pin__label", { hasText: "Capitana Vesna" })).toBeVisible();
  await expect(page.locator(".wiki-map-pin__label", { hasText: "???" })).toHaveCount(2);

  // F10a: el grafo del mundo (lienzo y lista) y el panel «Conexiones» de la Capitana Vesna no traen ninguna de las
  // aristas ocultas del seed (mención a «El traidor», relación al Oasis, mención de un bloque `gm`)…
  await page.goto("/w/eldoria/grafo");
  const graphCanvas = page.locator("[data-graph-ready]:visible");
  await expect(graphCanvas).toHaveAttribute("data-graph-ready", "true", { timeout: 45_000 });
  // F10b: las conexiones manuales ocultas (CANARIO-conexion-…) ni dibujan una arista ni salvan de huérfana a la página
  // que solo ellas conectan; sin herramientas de edición; sí llega la manual revelada a todos («Aliados»)
  expect
    .soft((await graphCanvas.getAttribute("data-node-positions")) ?? "")
    .not.toContain(SOLO_CONEXION);
  await expect.soft(page.getByRole("button", { name: "Conectar", exact: true })).toHaveCount(0);
  await page.getByRole("switch", { name: "Ver como lista" }).check();
  const graphList = page.getByRole("table", { name: "Conexiones entre páginas" });
  await expect(graphList).toBeVisible();
  await expect(graphList).not.toContainText("CANARIO-");
  await expect.soft(graphList).not.toContainText("Nodo solo-conexion");
  await expect.soft(graphList.getByRole("row").filter({ hasText: "Aliados" })).toHaveCount(1);
  await expect(graphList.getByRole("row").filter({ hasText: "Aldric III" })).toHaveCount(0);
  await page.goto(NPC_PAGE);
  await page.waitForLoadState("networkidle"); // con la página ya lista: un clic antes de tiempo no llega
  const connections = page.getByRole("region", { name: "Conexiones", exact: true });
  await connections.getByRole("button", { name: "Conexiones" }).click();
  await expect(connections.locator("[data-graph-ready]")).toHaveAttribute(
    "data-graph-ready",
    "true",
    {
      timeout: 45_000,
    },
  );
  await expect(connections.locator("[data-graph-ready]")).toHaveAttribute("data-graph-nodes", "2");
  // …y su panel «Conexiones» no ofrece gestionar nada ni trae las manuales ocultas
  await expect.soft(connections.getByRole("button", { name: "Agregar conexión" })).toHaveCount(0);
  expect.soft(await connections.innerText()).not.toContain("CANARIO-");
  // …y un grafo enfocado en una página oculta da el aviso de «no encontrada», sin ningún título
  for (const hidden of HIDDEN_PAGES) {
    await page.goto(`/w/eldoria/grafo?foco=${hidden.split("/").pop()}`);
    await expect
      .soft(page.getByText("No encontramos esa página, o no tenés acceso a ella."), hidden)
      .toBeVisible();
  }

  // F11a: el calendario le llega con «Selene» y sin la luna secreta del seed («Ira CANARIO-…»), ni en el detalle de un día
  await page.goto("/w/eldoria/calendario");
  await expect(page.getByRole("heading", { name: "Calendario", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle"); // con la página ya lista: un clic antes de tiempo no llega
  await page.locator("main [data-view] button").first().click();
  await expect(page.locator("main section")).toContainText("Selene:");
  await expect.soft(page.locator("main section")).not.toContainText("Ira");
  expect.soft(await page.content(), "calendario").not.toContain("CANARIO-6b1d9f3a");

  // F11b: la línea de tiempo del seed, sin el evento oculto ni su carril, y el enlace a una página oculta como «???»
  await page.goto("/w/eldoria/linea");
  await expect(page.getByRole("heading", { name: "Línea de tiempo", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle"); // con la página ya lista: un clic antes de tiempo no llega
  for (const mode of ["Línea", "Lista"]) {
    await page.getByRole("button", { name: mode, exact: true }).click();
    await expect(page.locator("main")).toContainText("Guerra del Paso");
    await expect.soft(page.locator("main")).not.toContainText("CANARIO-");
  }
  await page.getByRole("button", { name: /Un pacto en las sombras/ }).click();
  await expect(page.getByRole("region", { name: "Un pacto en las sombras" })).toContainText("???");
  expect.soft(await page.content(), "línea de tiempo").not.toContain("CANARIO-3d7a9c52");

  // F11c: las partidas en la línea. Ana (Los Lobos y Solo de Ana) recibe lo suyo, el inicio de su campaña y su «hoy»; nada de
  // «Arena» (el evento con CANARIO-7e5b1a94), de «El desierto» (inicio, día 440137) ni de su «hoy» (día 450211)
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  await expect(page.locator("main")).toContainText("Los Lobos cruzan el paso");
  await expect(page.locator("main")).toContainText("Lyra vuelve sola");
  await expect(page.locator("main")).toContainText("La guerra del norte empieza");
  await expect(page.locator("main")).toContainText("hoy · Los Lobos");
  await expect.soft(page.locator("main")).not.toContainText("Arena");
  await expect.soft(page.locator("main")).not.toContainText("El desierto");
  for (const secret of ["CANARIO-7e5b1a94", "440137", "450211"]) {
    expect.soft(await page.content(), `línea de tiempo: ${secret}`).not.toContain(secret);
  }
  // …y en «En tu partida…» de «Puerto Niebla» (que el evento de Arena también enlaza) solo los suyos
  await page.goto("/w/eldoria/p/e1d00000-0000-4000-8000-000000000102");
  const mine = page.getByRole("region", { name: "En tu partida…" });
  await expect(mine).toContainText("Los Lobos cruzan el paso");
  await expect.soft(mine).not.toContainText("CANARIO-");
  expect.soft(await page.content(), "página enlazada").not.toContain("CANARIO-7e5b1a94");

  // F11d: su diario de misiones trae lo revelado de sus dos partidas («Escoltar…» con su página como «???»); nada de la misión
  // oculta (CANARIO-9d4f2a6e), de las páginas ocultas (CANARIO-5c2e8b17 y …3b8e6f10, ids 71a1 y 71a2) ni de las fechas sugeridas
  await page.goto("/w/eldoria/misiones");
  await expect(page.getByRole("heading", { name: "Misiones", level: 1 })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Escoltar a la Capitana Vesna");
  await expect(page.getByRole("main")).toContainText("Cartas para el norte");
  await expect(page.getByRole("main")).toContainText("???");
  for (const secret of [
    "CANARIO-",
    "436611",
    "436999",
    "437123",
    "437456",
    "000071a1",
    "000071a2",
  ]) {
    expect.soft(await page.content(), `misiones: ${secret}`).not.toContain(secret);
  }

  // Escribir a mano la URL de algo oculto, la papelera o los ajustes del GM: 404
  // (F6.7: también la revisión de una solicitud de Bruno, que es solo para el GM)
  for (const path of [
    ...HIDDEN_PAGES,
    "/w/eldoria/p/e1d00000-0000-4000-8000-0000000071a1", // F11d: la página oculta de una misión que Ana sí ve
    "/w/eldoria/p/e1d00000-0000-4000-8000-0000000071a2", // F11d: la de la misión oculta
    HIDDEN_MAP,
    CANARY_DUNGEON, // la mazmorra del canario no tiene nada revelado: no existe para Ana

    "/w/eldoria/papelera",
    "/w/eldoria/ajustes",
    "/w/eldoria/ajustes/calendarios",
    "/w/eldoria/solicitudes/e1d00000-0000-4000-8000-000000000a01",
  ]) {
    await page.goto(path);
    // soft: si falla, sigue hasta el final para listar también qué se filtró
    await expect.soft(page.getByText("Página no encontrada"), path).toBeVisible();
  }
  // (el documento entero, también lo que Next deja escondido en el HTML, sin el texto del canario)
  await page.goto(CANARY_DUNGEON);
  await expect.soft(page.getByText("Página no encontrada"), CANARY_DUNGEON).toBeVisible();
  expect.soft(await page.content(), CANARY_DUNGEON).not.toContain("CANARIO-mazmorra");
  // La lista y la Cripta (que sí ve, recortada a lo revelado) tampoco traen nada del canario ni de lo oculto de la Cripta
  await page.goto(DUNGEONS_LIST);
  await expect
    .soft(page.getByRole("link", { name: "Abrir la mazmorra Cripta de prueba" }))
    .toBeVisible();
  expect.soft(await page.content(), DUNGEONS_LIST).not.toContain("CANARIO-mazmorra");
  await page.goto(SEED_DUNGEON);
  await expect
    .soft(
      page
        .locator("svg[aria-label^='Plano de Cripta de prueba']")
        .filter({ visible: true })
        .first(),
      SEED_DUNGEON,
    )
    .toBeVisible();
  expect.soft(await page.content(), SEED_DUNGEON).not.toContain("CANARIO-mazmorra");

  expect(await leaksSoFar()).toEqual([]);
});

test("las tiradas llegan al instante a toda la partida (tiempo real)", async ({ browser }) => {
  const ana = await browser.newPage();
  const bruno = await browser.newPage();
  await signIn(ana, "ana@wiki.local");
  await signIn(bruno, "bruno@wiki.local");
  await bruno.goto("/w/eldoria");
  await playAs(bruno, "Tork · Los Lobos");
  await openDice(bruno);
  const brunoLog = bruno
    .getByRole("complementary", { name: "Dados" })
    .getByRole("region", { name: "Registro de la partida" });
  await expect(brunoLog.getByText("Romper la puerta")).toBeVisible();
  // El aviso de tiempo real ya está conectado ("En directo")
  await expect(brunoLog.getByText("En directo")).toBeVisible({ timeout: 15_000 });

  await ana.goto("/w/eldoria");
  await playAs(ana, "Lyra · Los Lobos");
  await openDice(ana);
  const anaDice = ana.getByRole("complementary", { name: "Dados" });
  await anaDice.getByText("Fórmula y modificadores").click();
  await anaDice.getByLabel("Fórmula").fill("3d7 + 2");
  await anaDice.getByRole("button", { name: "Tirar 3d7 + 2" }).click();
  await expect(anaDice.getByRole("status")).toContainText("3d7");
  // Bruno no recarga nada: el aviso de tiempo real trae la tirada de Ana
  await expect(brunoLog.getByText("3d7 + 2").first()).toBeVisible({ timeout: 15_000 });
  await expect(brunoLog.getByText("Lyra (Ana)").first()).toBeVisible();
  await ana.close();
  await bruno.close();
});

test("el GM inicia y termina la sesión y la partida lo ve al instante", async ({ browser }) => {
  const gm = await browser.newPage();
  const bruno = await browser.newPage();
  await signIn(gm, "gm@wiki.local");
  await signIn(bruno, "bruno@wiki.local");
  await bruno.goto("/w/eldoria");
  await playAs(bruno, "Tork · Los Lobos");
  // (para tirar hace falta el panel de Dados: "Registro de tiradas" solo muestra el registro)
  await openDice(bruno);
  const brunoDice = bruno.getByRole("complementary", { name: "Dados" });
  const brunoLog = brunoDice.getByRole("region", { name: "Registro de la partida" });
  await expect(brunoLog.getByText("En directo")).toBeVisible({ timeout: 15_000 });

  await gm.goto("/w/eldoria");
  // (con la página ya lista: elegir antes de tiempo no llega a guardarse)
  await gm.waitForLoadState("networkidle");
  await openContext(gm);
  const current = gm.getByLabel("Partida en curso");
  if (!(await current.locator("option:checked").textContent())?.includes("Los Lobos")) {
    await Promise.all([
      gm.waitForResponse((response) => response.request().method() === "POST"),
      current.selectOption({ label: "La guerra del norte · Los Lobos" }),
    ]);
    // El panel de dados vuelve a empezar al cambiar de partida: se abre con la página ya al día
    await gm.reload();
  }
  await openDice(gm);
  const gmDice = gm.getByRole("complementary", { name: "Dados" });
  // (si hay una sesión abierta, p. ej. la automática de las tiradas de Ana, se cierra primero)
  const end = gmDice.getByRole("button", { name: "Terminar sesión" });
  await expect(gmDice.getByText(/en curso|Sin sesión en curso/).first()).toBeVisible();
  if (await end.isVisible()) {
    await end.click();
    await expect(gmDice.getByText("Sin sesión en curso")).toBeVisible();
  }
  // (título único: en la base local quedan las sesiones de otras ejecuciones)
  const ambush = `La emboscada ${Date.now().toString(36)}`;
  await gmDice.getByLabel("Título (opcional)").fill(ambush);
  await gmDice.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(gmDice.getByText(`: ${ambush} · en curso`)).toBeVisible();

  // Bruno lo ve sin recargar, y su tirada queda en la sesión nueva
  await expect(brunoLog.getByText(`: ${ambush} · en curso`)).toBeVisible({
    timeout: 15_000,
  });
  await brunoDice.getByRole("button", { name: "Sumar un d12" }).click();
  await brunoDice.getByRole("button", { name: "Tirar 1d12" }).click();
  await expect(brunoDice.getByRole("status")).toContainText("1d12");
  await expect(brunoLog.getByRole("region", { name: ambush })).toContainText("1d12");

  await gmDice.getByRole("button", { name: "Terminar sesión" }).click();
  await expect(brunoLog.getByText("Sin sesión en curso")).toBeVisible({ timeout: 15_000 });
  await gm.close();
  await bruno.close();
});

test("Ana usa su ficha y Bruno lo ve en directo; el GM crea la ficha de Tork", async ({
  browser,
}) => {
  test.setTimeout(90_000); // tres personas a la vez y esperas de tiempo real
  const ana = await browser.newPage();
  const bruno = await browser.newPage();
  const gm = await browser.newPage();
  await signIn(ana, "ana@wiki.local");
  await signIn(bruno, "bruno@wiki.local");
  await signIn(gm, "gm@wiki.local");

  await ana.goto("/w/eldoria");
  await playAs(ana, "Lyra · Los Lobos");
  const sheetPage = await sheetHref(ana, "Lyra");

  // Bruno mira la ficha de Lyra (sus "Recursos" son públicos), pero no puede tocarla
  await bruno.goto(sheetPage);
  await openNow(bruno);
  // (el resumen de «Ahora en juego» muestra la vida aunque el panel se pliegue al refrescar en directo)
  const brunoVida = bruno
    .getByRole("button", { name: /^Ahora en juego/ })
    .filter({ visible: true })
    .first();
  await expect(brunoVida).toContainText("9/10");
  await expect(bruno.getByRole("button", { name: "Restar a Vida" })).toHaveCount(0);
  await expect(bruno.locator('[data-live-sheet="on"]')).toHaveCount(1, { timeout: 15_000 });

  // Ana pierde un punto de vida: Bruno lo ve sin recargar
  await ana.goto(sheetPage);
  await openNow(ana);
  await expect(ana.locator('[data-live-sheet="on"]')).toHaveCount(1, { timeout: 15_000 });
  const anaVida = ana.getByRole("region", { name: "Recursos" });
  await anaVida.getByRole("button", { name: "Restar a Vida" }).click();
  await expect(anaVida.getByRole("textbox", { name: "Vida", exact: true })).toHaveValue("8");
  await expect(brunoVida).toContainText("8/10", { timeout: 15_000 });
  await anaVida.getByRole("button", { name: "Sumar a Vida" }).click();
  await expect(brunoVida).toContainText("9/10", { timeout: 15_000 });
  await expect(ana.locator('[data-sheet-saving="no"]')).toBeAttached();

  // El GM crea la ficha de Tork en Los Lobos desde la portada (si un intento anterior no lo hizo)
  await gm.goto("/w/eldoria/ajustes?s=campanas");
  // (la fila de Tork en su partida, no "La deuda de Tork" del árbol; los ajustes son un popup, fuera de main)
  const torkRow = (scope: Locator) =>
    scope.getByRole("listitem").filter({ hasText: /Tork/ }).first();
  const tork = torkRow(gm.getByRole("dialog", { name: /^Ajustes del mundo/ }));
  const create = tork.getByRole("button", { name: /Crear ficha/ });
  // (con la página ya lista: un clic antes de tiempo no llega al formulario)
  await gm.waitForLoadState("networkidle");
  if (await create.isVisible()) await create.click();
  await expect(tork.getByRole("link", { name: "Ficha", exact: true })).toBeVisible({
    timeout: 15_000,
  });

  // Bruno la ve en su partida y en "Mi ficha"; Ana no ve la de Tork
  await bruno.goto("/w/eldoria");
  await playAs(bruno, "Tork · Los Lobos");
  await openSheet(bruno, "Tork");
  await expect(bruno.getByRole("heading", { name: "Tork", level: 1 })).toBeVisible();
  await ana.goto("/w/eldoria");
  await expect(
    torkRow(ana.getByRole("main")).getByRole("link", { name: "Ficha", exact: true }),
  ).toHaveCount(0);
  await ana.close();
  await bruno.close();
  await gm.close();
});

test("DoD F5: en el móvil, Ana tira desde su ficha y todos lo ven bajo «Sesión N»; el GM tira en secreto", async ({
  browser,
}) => {
  test.setTimeout(120_000); // tres personas a la vez, una en el móvil, y esperas de tiempo real
  const gm = await browser.newPage();
  const bruno = await browser.newPage();
  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true });
  const ana = await phone.newPage();
  await signIn(gm, "gm@wiki.local");
  await signIn(bruno, "bruno@wiki.local");
  await signIn(ana, "ana@wiki.local");

  // El GM empieza la sesión de esta noche en Los Lobos (cerrando la que hubiera abierta)
  await gm.goto("/w/eldoria");
  // (con la página ya lista: elegir antes de tiempo no llega a guardarse)
  await gm.waitForLoadState("networkidle");
  await openContext(gm);
  const current = gm.getByLabel("Partida en curso");
  if (!(await current.locator("option:checked").textContent())?.includes("Los Lobos")) {
    await Promise.all([
      gm.waitForResponse((response) => response.request().method() === "POST"),
      current.selectOption({ label: "La guerra del norte · Los Lobos" }),
    ]);
    await gm.reload();
  }
  // (para tirar hace falta el panel de Dados: "Registro de tiradas" solo muestra el registro)
  await openDice(gm);
  const gmDice = gm.getByRole("complementary", { name: "Dados" });
  await expect(gmDice.getByText(/en curso|Sin sesión en curso/).first()).toBeVisible();
  const end = gmDice.getByRole("button", { name: "Terminar sesión" });
  if (await end.isVisible()) {
    await end.click();
    await expect(gmDice.getByText("Sin sesión en curso")).toBeVisible();
  }
  // (título único: en la base local quedan las sesiones de otras ejecuciones)
  const night = `La noche del DoD ${Date.now().toString(36)}`;
  await gmDice.getByLabel("Título (opcional)").fill(night);
  await gmDice.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(gmDice.getByText(`: ${night} · en curso`)).toBeVisible();

  // Bruno mira el registro en directo
  await bruno.goto("/w/eldoria");
  await playAs(bruno, "Tork · Los Lobos");
  await openDice(bruno);
  const brunoLog = bruno
    .getByRole("complementary", { name: "Dados" })
    .getByRole("region", { name: "Registro de la partida" });
  await expect(brunoLog.getByText("En directo")).toBeVisible({ timeout: 15_000 });
  const tonight = brunoLog.getByRole("region", { name: night });

  // Ana, en el móvil: «Personajes» en la barra de abajo y el botón de tirada de su ficha
  await ana.goto("/w/eldoria");
  await playAs(ana, "Lyra · Los Lobos");
  await openSheet(ana, "Lyra", false);
  await ana.waitForURL("**/fichas/**");
  await expect(ana.locator('[data-live-sheet="on"]')).toBeAttached({ timeout: 15_000 });
  await openNow(ana);
  await ana.getByRole("button", { name: "Tirar STR" }).first().tap();
  await expect(ana.getByRole("complementary", { name: "Dados" }).getByRole("status")).toContainText(
    "Tirar STR",
  );
  await expect(tonight).toContainText("Tirar STR", { timeout: 15_000 });

  // El GM tira sin tocar nada: es secreta y Bruno solo sabe que tiró
  const showIt = gmDice.getByRole("checkbox", { name: "Mostrar a los jugadores" });
  await expect(showIt).not.toBeChecked();
  await gmDice.getByRole("button", { name: "Tirar 1d20" }).click();
  const secret = tonight.getByRole("listitem").filter({ hasText: "El GM tiró en secreto" });
  // (solo el aviso y la hora: ni dado, ni fórmula, ni resultado)
  await expect(secret).toHaveText(/^\s*El GM tiró en secreto\s*\d{1,2}:\d{2}\D*$/, {
    timeout: 15_000,
  });

  // Con la casilla tildada, esa tirada sí la ve Bruno
  await showIt.check();
  await gmDice.getByRole("button", { name: "Sumar un d12" }).click();
  await gmDice.getByRole("button", { name: "Tirar 1d12" }).click();
  await expect(tonight).toContainText("1d12", { timeout: 15_000 });

  // Al terminar, el informe de la sesión lo recoge todo
  await gmDice.getByRole("button", { name: "Terminar sesión" }).click();
  await expect(gmDice.getByText("Sin sesión en curso")).toBeVisible();
  await gm.goto("/w/eldoria/ajustes?s=campanas");
  await gm
    .getByRole("dialog", { name: /^Ajustes del mundo/ })
    .getByRole("listitem")
    .filter({ hasText: night })
    .getByRole("link", { name: "Informe" })
    .click();
  const report = gm.getByRole("region", { name: /Tiradas \(3\)/ });
  await expect(report).toContainText("Lyra (Ana) · Tirar STR");
  await expect(report).toContainText("(Secreta)");
  await gm.getByRole("link", { name: "Ver todos los cambios de la sesión" }).click();
  await expect(gm.getByRole("heading", { name: "Auditoría", level: 1 })).toBeVisible();

  // Un jugador no llega ni al informe ni a la auditoría
  await bruno.goto(gm.url());
  await expect(bruno.getByText("Página no encontrada")).toBeVisible();
  await gm.close();
  await bruno.close();
  await phone.close();
});

test("Ana escribe su cuaderno: Bruno lee solo lo que ella comparte con Tork", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const ana = await browser.newPage();
  const bruno = await browser.newPage();
  await signIn(ana, "ana@wiki.local");
  await signIn(bruno, "bruno@wiki.local");

  // Ana abre su diario (la primera vez se crea): un cuaderno de secciones, todas privadas (FP.5)
  await ana.goto("/w/eldoria");
  await playAs(ana, "Lyra · Los Lobos");
  await ana.goto("/w/eldoria/diario");
  const open = ana.getByRole("button", { name: "Abrir mi diario" });
  const journal = ana.getByRole("heading", { name: "Diario de Lyra · Los Lobos", level: 1 });
  // (la página llega por partes: se espera a que salga el botón o, si ya existe, el diario)
  await expect(open.or(journal)).toBeVisible();
  await ana.waitForLoadState("networkidle"); // el botón ya responde
  if (await open.isVisible()) await open.click();
  await expect(journal).toBeVisible({ timeout: 15_000 });
  const folderUrl = new URL(ana.url()).pathname;

  // (títulos únicos: en la base local quedan las secciones de otras ejecuciones)
  const run = Date.now().toString(36);
  const sharedTitle = `Lyra, día 1 (${run})`;
  const shared = await newSection(
    ana,
    folderUrl,
    sharedTitle,
    "Hoy conocimos a la Capitana Vesna.",
  );
  // F6.2: un segundo párrafo privado, que sigue siendo solo de Ana aunque comparta la sección
  await ana.keyboard.press("Enter");
  await expect(ana.locator("[contenteditable=true]:focus")).toHaveText("");
  await ana.keyboard.type("Pero me da miedo.");
  await makeSecondPrivate(ana, shared);
  await shareWithTork(shared);
  const sharedUrl = await shared.getByRole("link", { name: "Abrir sola" }).getAttribute("href");

  const privateTitle = `Lo que Lyra calla (${run})`;
  const hidden = await newSection(ana, folderUrl, privateTitle, "No me fío de Tork.");
  await expect(hidden.getByText("Privada", { exact: true })).toBeVisible();
  const privateUrl = await hidden.getByRole("link", { name: "Abrir sola" }).getAttribute("href");

  // Una nota rápida va a la sección de hoy (sin pensar en títulos)
  const note = ana.getByRole("form", { name: "Nota rápida" });
  await note.getByRole("textbox").fill(`Nota rápida ${run}`);
  await note.getByRole("button", { name: "Anotar" }).click();
  await expect(ana).toHaveURL(/[?&]n=/);
  await expect(shown(ana).getByText(`Nota rápida ${run}`)).toBeVisible();

  // Bruno ve en el cuaderno de Ana solo lo compartido, sin poder escribir, y nada de lo privado
  await bruno.goto(folderUrl);
  await expect(shown(bruno).getByRole("heading", { name: sharedTitle, exact: true })).toBeVisible();
  await expect(shown(bruno).getByText(privateTitle)).toHaveCount(0);
  await expect(shown(bruno).getByText(`Nota rápida ${run}`)).toHaveCount(0);
  await expect(bruno.getByRole("form", { name: "Nota rápida" })).toHaveCount(0);
  await bruno.goto(sharedUrl!);
  await expect(shown(bruno).getByText("Hoy conocimos a la Capitana Vesna.")).toBeVisible();
  await expect(shown(bruno).getByText("Pero me da miedo.")).toHaveCount(0);
  await expect(shown(bruno).locator("[contenteditable=true]")).toHaveCount(0);
  await bruno.goto(privateUrl!);
  await expect(bruno.getByText("Página no encontrada")).toBeVisible();
  await ana.close();
  await bruno.close();
});

test("Ana pide más sobre una parte de la Capitana Vesna, lo ve pendiente y lo retira", async ({
  page,
}) => {
  // F6.3 (REQ-01b, REQ-05, K-04): pedir no revela nada y las solicitudes de Bruno (seed, con
  // CANARIO-…) nunca le llegan
  const leaksSoFar = watchLeaks(page);
  await signIn(page, "ana@wiki.local");
  await page.goto("/w/eldoria");
  await playAs(page, "Lyra · Los Lobos");
  await page.goto(NPC_PAGE);
  const paragraph = shown(page).getByText("Dicen que nunca ha perdido un duelo.");
  await paragraph.hover();
  await paragraph
    .locator("xpath=ancestor::div[contains(@class, 'group')][1]")
    .getByRole("button", { name: "Pedir más sobre esto" })
    .click();
  const form = page.getByRole("form", { name: "Pedir información al GM" });
  await expect(form).toContainText("Dicen que nunca ha perdido un duelo.");
  const reason = `Lyra la retó a un duelo de práctica (${Date.now().toString(36)})`;
  await form.getByLabel("¿Por qué tu personaje lo sabría?").fill(reason);
  await form.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Solicitud enviada" })).toBeVisible();
  // (el panel de dados también tiene un «status»: se busca por su texto)

  await page.getByRole("link", { name: "Ver mis solicitudes" }).click();
  await expect(page.getByRole("heading", { name: "Mis solicitudes", level: 1 })).toBeVisible();
  const mine = page.getByRole("listitem").filter({ hasText: reason });
  await expect(mine).toContainText("Pendiente");
  await expect(mine).toContainText("Capitana Vesna");
  await expect(mine).toContainText("Dicen que nunca ha perdido un duelo.");
  await expect(page.getByText("contrabandistas")).toHaveCount(0);
  // (deja la base como estaba: máximo 5 pendientes)
  await mine.getByRole("button", { name: "Retirar" }).click();
  await expect(mine).toHaveCount(0);
  expect(await leaksSoFar()).toEqual([]);
});

test("el GM revisa en su bandeja lo que Lyra aún no sabe y rechaza la solicitud", async ({
  browser,
}) => {
  // F6.4 (REQ-02): el GM ve la página entera marcando lo que ese personaje no ve; Ana solo
  // recibe el estado y el mensaje (revelar de verdad lo prueba request_inbox.test.sql)
  test.setTimeout(60_000);
  const ana = await browser.newPage();
  const gm = await browser.newPage();
  const leaksSoFar = watchLeaks(ana);
  await signIn(ana, "ana@wiki.local");
  await signIn(gm, "gm@wiki.local");
  await ana.goto("/w/eldoria");
  await playAs(ana, "Lyra · Los Lobos");
  await ana.goto(NPC_PAGE);
  await shown(ana).getByRole("button", { name: "Solicitar información" }).click();
  const reason = `Lyra estuvo en el cuartel (${Date.now().toString(36)})`;
  await ana.getByLabel("¿Por qué tu personaje lo sabría?").fill(reason);
  await ana.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(ana.getByRole("status").filter({ hasText: "Solicitud enviada" })).toBeVisible();
  // (el panel de dados también tiene un «status»: se busca por su texto)

  // F6.6: al GM le llega el aviso a la campana
  await gm.goto("/w/eldoria");
  await gm.getByRole("button", { name: /^Avisos: \d+ sin leer/ }).click();
  await expect(
    gm
      .getByRole("dialog", { name: "Avisos" })
      .getByText("Lyra · Los Lobos pidió información sobre «Capitana Vesna»")
      .first(),
  ).toBeVisible();
  await gm.goto("/w/eldoria/solicitudes");
  await expect(gm.getByRole("heading", { name: "Solicitudes de los jugadores" })).toBeVisible();
  await gm.getByRole("link").filter({ hasText: reason }).click();
  await expect(gm.getByRole("heading", { name: "Solicitud de Lyra · Los Lobos" })).toBeVisible();
  const form = gm.getByRole("form", { name: "Lo que Lyra · Los Lobos aún no ve" });
  // El panel oculto "Trasfondo oscuro" se puede marcar; lo que ya ve sale con ✓
  await expect(form.getByRole("checkbox", { name: /Trasfondo oscuro/ })).toBeVisible();
  await expect(form.getByText("Todo el puerto la conoce por su voz de trueno.")).toBeVisible();
  await expect(form.getByRole("checkbox", { name: /voz de trueno/ })).toHaveCount(0);
  await form.getByLabel("Mensaje para el jugador (opcional)").fill("Lyra nunca entró allí.");
  await form.getByRole("button", { name: "Rechazar" }).click();
  await expect(gm.getByText("Resuelta: Rechazada")).toBeVisible();

  await ana.goto("/w/eldoria/solicitudes");
  const mine = ana.getByRole("listitem").filter({ hasText: reason });
  await expect(mine).toContainText("Rechazada");
  await expect(mine).toContainText("Lyra nunca entró allí.");
  await expect(mine.getByRole("button", { name: "Retirar" })).toHaveCount(0);
  // F6.6: y el aviso en su campana
  await ana.getByRole("button", { name: /^Avisos: \d+ sin leer/ }).click();
  await expect(
    ana
      .getByRole("dialog", { name: "Avisos" })
      .getByText("Tu solicitud sobre «Capitana Vesna» fue rechazada")
      .first(),
  ).toBeVisible();
  expect(await leaksSoFar()).toEqual([]);
  await ana.close();
  await gm.close();
});

test("Ana sigue una mención a un bloque y pide información desde un ??? (clic derecho)", async ({
  browser,
}) => {
  // F6.5 (NAV-09, REQ-01c, REQ-08): Puerto Niebla menciona «Capitana Vesna › Apariencia» (Ana la
  // ve) y el panel oculto «Trasfondo oscuro» (Ana ve ???, sin su título con CANARIO-…)
  test.setTimeout(60_000);
  const ana = await browser.newPage();
  const gm = await browser.newPage();
  const leaksSoFar = watchLeaks(ana);
  await signIn(ana, "ana@wiki.local");
  await signIn(gm, "gm@wiki.local");
  await ana.goto("/w/eldoria");
  await playAs(ana, "Lyra · Los Lobos");
  await ana.goto("/w/eldoria/p/e1d00000-0000-4000-8000-000000000102");
  const sentence = shown(ana).locator("[id^='b-']", { hasText: "Su aspecto:" });
  const toBlock = sentence.locator("a.mention", { hasText: "Capitana Vesna › Apariencia" });
  await expect(toBlock).toHaveAttribute("href", /\/p\/00000115#b-/);
  const unknown = sentence.locator("[data-mention-hidden]");
  await expect(unknown).toHaveText("???");

  // Clic derecho sobre el ??? → "Solicitar información"
  // (con la página ya lista: antes de tiempo se abre el menú del navegador)
  await ana.waitForLoadState("networkidle");
  await unknown.click({ button: "right" });
  await ana.getByRole("menu", { name: "Enlace desconocido" }).getByRole("menuitem").click();
  const form = ana.getByRole("form", { name: "Pedir información al GM" });
  await expect(form).toContainText("Sobre el enlace desconocido (???)");
  const reason = `Lyra oyó hablar de su pasado (${Date.now().toString(36)})`;
  await form.getByLabel("¿Por qué tu personaje lo sabría?").fill(reason);
  await form.getByRole("button", { name: "Enviar solicitud" }).click();
  // (el panel de dados también tiene un «status»: se busca por su texto)
  await expect(ana.getByRole("status").filter({ hasText: "Solicitud enviada" })).toBeVisible({
    timeout: 15_000,
  });
  await ana.goto("/w/eldoria/solicitudes");
  const mine = ana.getByRole("listitem").filter({ hasText: reason });
  await expect(mine).toContainText("???"); // ni el título de la página pedida
  await expect(mine).toContainText("Su aspecto: Capitana Vesna");
  await expect(mine.getByRole("link", { name: "Capitana Vesna" })).toHaveCount(0);

  // El GM ve el enlace real y desde dónde se pidió (REQ-08)
  await gm.goto("/w/eldoria/solicitudes");
  await gm.getByRole("link").filter({ hasText: reason }).click();
  await expect(gm.getByText("Lo pidió desde un enlace desconocido (???) en")).toBeVisible();
  const detail = gm.getByRole("main");
  await expect(detail.getByRole("link", { name: "Puerto Niebla", exact: true })).toBeVisible();
  await expect(detail.getByText("Apunta a la parte:")).toBeVisible();
  await expect(detail.getByRole("link", { name: /Trasfondo oscuro/ })).toBeVisible();

  // (deja la base como estaba)
  await mine.getByRole("button", { name: "Retirar" }).click();
  await expect(mine).toHaveCount(0);
  expect(await leaksSoFar()).toEqual([]);
  await ana.close();
  await gm.close();
});

test("DoD v1.0: una noche de partida con diario, solicitudes y avisos, sin fugas de secretos", async ({
  browser,
}) => {
  // DoD v1.0 (ROADMAP F6): la wiki y la mesa de juego para una partida real. El GM prepara una
  // página con un secreto, abre la sesión; Ana escribe su diario (con un párrafo privado) y pide
  // información; el GM se entera por la campana y le revela el secreto SOLO a ella. Bruno, de la
  // misma partida, nunca recibe ni el secreto, ni lo privado del diario, ni la solicitud de Ana.
  test.setTimeout(180_000);
  const run = Date.now().toString(36);
  const tower = `La torre del faro ${run}`;
  const secret = `SECRETO-${run} La llave está bajo la tercera losa.`;
  const diaryPrivate = `PRIVADO-${run} Creo que Tork esconde algo.`;
  const reason = `MOTIVO-${run} Lyra contó los cerrojos y vio una losa suelta.`;
  const gm = await browser.newPage();
  const ana = await browser.newPage();
  const bruno = await browser.newPage();
  const anaLeaks = watchLeaks(ana);
  // (Bruno sí puede recibir los CANARIO de Tork: aquí se vigila lo de Ana y el secreto)
  const brunoLeaks = watchLeaks(bruno, [`SECRETO-${run}`, `PRIVADO-${run}`, `MOTIVO-${run}`]);
  await signIn(gm, "gm@wiki.local");
  await signIn(ana, "ana@wiki.local");
  await signIn(bruno, "bruno@wiki.local");
  await ana.goto("/w/eldoria");
  await playAs(ana, "Lyra · Los Lobos");
  await bruno.goto("/w/eldoria");
  await playAs(bruno, "Tork · Los Lobos");

  // 1. El GM juega en Los Lobos y abre la sesión
  await gm.goto("/w/eldoria");
  // (con la página ya lista: elegir antes de tiempo no llega a guardarse)
  await gm.waitForLoadState("networkidle");
  await openContext(gm);
  const current = gm.getByLabel("Partida en curso");
  if (!(await current.locator("option:checked").textContent())?.includes("Los Lobos")) {
    await Promise.all([
      gm.waitForResponse((response) => response.request().method() === "POST"),
      current.selectOption({ label: "La guerra del norte · Los Lobos" }),
    ]);
    await gm.reload();
  }
  await openDice(gm);
  const gmDice = gm.getByRole("complementary", { name: "Dados" });
  const end = gmDice.getByRole("button", { name: "Terminar sesión" });
  await expect(gmDice.getByText(/en curso|Sin sesión en curso/).first()).toBeVisible();
  if (await end.isVisible()) {
    await end.click();
    await expect(gmDice.getByText("Sin sesión en curso")).toBeVisible();
  }
  await gmDice.getByLabel("Título (opcional)").fill(`Noche del DoD v1.0 ${run}`);
  await gmDice.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(gmDice.getByText(`Noche del DoD v1.0 ${run} · en curso`)).toBeVisible();
  await closeDice(gmDice);

  // 2. Prepara una página nueva (nace oculta, R-06): un párrafo para el grupo y un secreto oculto
  await createPageFromList(gm, tower);
  await expect(gm.getByRole("heading", { name: tower, level: 1 })).toBeVisible();
  const towerUrl = gm.url();
  await shown(gm).locator("[contenteditable=true]").first().click();
  await gm.keyboard.type("La puerta está cerrada con tres cerrojos.");
  await gm.keyboard.press("Enter");
  await expect(gm.locator("[contenteditable=true]:focus")).toHaveText("");
  await gm.keyboard.type(secret);
  await shown(gm)
    .getByRole("button", { name: "Opciones del bloque (arrastra para mover)" })
    .nth(1)
    .click();
  await gm.getByRole("menu").getByRole("radio", { name: "Oculto (solo tú)" }).check();
  await gm.mouse.click(700, 700); // fuera del menú (en el contenido): se cierra
  await expect(shown(gm).getByText("Autoguardado", { exact: true })).toBeVisible();
  await gm.getByRole("button", { name: "Revelar a la partida en curso (Los Lobos)" }).click();
  await expect(gm.getByText("Ya está revelada a Los Lobos")).toBeVisible();

  // 3. Bruno y Ana ven la página, pero no el secreto
  for (const player of [ana, bruno]) {
    await player.goto(towerUrl);
    await expect(
      shown(player).getByText("La puerta está cerrada con tres cerrojos."),
    ).toBeVisible();
    await expect(shown(player).getByText(/SECRETO-/)).toHaveCount(0);
  }

  // 4. Ana escribe su diario de la noche: lo comparte con Tork, con un párrafo privado
  await ana.goto("/w/eldoria/diario");
  const open = ana.getByRole("button", { name: "Abrir mi diario" });
  const journal = ana.getByRole("heading", { name: "Diario de Lyra · Los Lobos", level: 1 });
  await expect(open.or(journal)).toBeVisible();
  await ana.waitForLoadState("networkidle");
  if (await open.isVisible()) await open.click();
  await expect(journal).toBeVisible({ timeout: 15_000 });
  const night = await newSection(
    ana,
    new URL(ana.url()).pathname,
    `Noche del faro ${run}`,
    "Subimos a la torre del faro.",
  );
  await ana.keyboard.press("Enter");
  await expect(ana.locator("[contenteditable=true]:focus")).toHaveText("");
  await ana.keyboard.type(diaryPrivate);
  await makeSecondPrivate(ana, night);
  await shareWithTork(night);
  const entryUrl = await night.getByRole("link", { name: "Abrir sola" }).getAttribute("href");

  // 5. Ana pide más sobre la puerta
  await ana.goto(towerUrl);
  const door = shown(ana).getByText("La puerta está cerrada con tres cerrojos.");
  await door.hover();
  await door
    .locator("xpath=ancestor::div[contains(@class, 'group')][1]")
    .getByRole("button", { name: "Pedir más sobre esto" })
    .click();
  await ana.getByLabel("¿Por qué tu personaje lo sabría?").fill(reason);
  await ana.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(ana.getByRole("status").filter({ hasText: "Solicitud enviada" })).toBeVisible();
  // (el panel de dados también tiene un «status»: se busca por su texto)

  // 6. El GM se entera por la campana y revela el secreto solo a Lyra
  await gm.goto("/w/eldoria");
  await gm.getByRole("button", { name: /^Avisos: \d+ sin leer/ }).click();
  await gm
    .getByRole("dialog", { name: "Avisos" })
    .getByText(`Lyra · Los Lobos pidió información sobre «${tower}»`)
    .click();
  await expect(gm.getByRole("heading", { name: "Solicitud de Lyra · Los Lobos" })).toBeVisible();
  const review = gm.getByRole("form", { name: "Lo que Lyra · Los Lobos aún no ve" });
  await review.getByRole("checkbox", { name: /SECRETO-/ }).check();
  await review.getByLabel("Mensaje para el jugador (opcional)").fill("Bien visto.");
  await review.getByRole("button", { name: "Revelar lo marcado" }).click();
  await expect(gm.getByText("Resuelta: Aprobada")).toBeVisible();

  // 7. Ana recibe el aviso y ve el secreto; Bruno sigue sin verlo
  await ana.goto("/w/eldoria");
  await ana.getByRole("button", { name: /^Avisos: \d+ sin leer/ }).click();
  await expect(
    ana
      .getByRole("dialog", { name: "Avisos" })
      .getByText(`Tu solicitud sobre «${tower}» fue aprobada`),
  ).toBeVisible();
  await ana.goto(towerUrl);
  await expect(shown(ana).getByText(secret)).toBeVisible();
  await bruno.goto(towerUrl);
  await expect(shown(bruno).getByText("La puerta está cerrada con tres cerrojos.")).toBeVisible();
  await expect(shown(bruno).getByText(/SECRETO-/)).toHaveCount(0);
  // Le avisaron de la página que se reveló a la partida, y de la solicitud de Ana no sabe nada
  await bruno.getByRole("button", { name: /^Avisos/ }).click();
  const brunoBell = bruno.getByRole("dialog", { name: "Avisos" });
  await expect(brunoBell.getByText(`Nueva información en «${tower}»`)).toBeVisible();
  await expect(brunoBell.getByText(`Tu solicitud sobre «${tower}»`)).toHaveCount(0);
  await bruno.keyboard.press("Escape");
  // …y lee lo que Ana compartió con Tork, sin su párrafo privado
  await bruno.goto(entryUrl!);
  await expect(shown(bruno).getByText("Subimos a la torre del faro.")).toBeVisible();
  await expect(shown(bruno).getByText(/PRIVADO-/)).toHaveCount(0);

  // 8. Fin de la sesión
  await gm.goto("/w/eldoria");
  await openDice(gm);
  await gmDice.getByRole("button", { name: "Terminar sesión" }).click();
  await expect(gmDice.getByText("Sin sesión en curso")).toBeVisible();

  expect(await brunoLeaks()).toEqual([]);
  expect(await anaLeaks()).toEqual([]);
  await gm.close();
  await ana.close();
  await bruno.close();
});

test("control: el GM sí recibe los CANARIO (el detector funciona)", async ({ page }) => {
  const leaksSoFar = watchLeaks(page);
  await signIn(page, "gm@wiki.local");
  await page.goto("/w/eldoria");
  await openWikiList(page);
  await expect(tree(page)).toContainText("El traidor");
  // …y también los de la página de NPC (bloques, propiedades y la pestaña de imagen ocultas)
  await page.goto(NPC_PAGE);
  await expect(page.getByRole("heading", { name: "Capitana Vesna", level: 1 })).toBeVisible();
  // F5.2: el GM ve la ficha entera, y la fórmula con la Corrupción calculada (10 − 4)
  await page.goto("/w/eldoria/fichas");
  await page.getByRole("region", { name: "Los Lobos" }).getByRole("link", { name: "Lyra" }).click();
  await openNow(page);
  await expect(
    page.getByLabel("Resistencia a la oscuridad", { exact: true }).filter({ visible: true }),
  ).toHaveValue("6");
  // Mazmorras: el GM sí abre la mazmorra del canario (su nombre, sala, notas y pin llevan CANARIO-mazmorra)
  await page.goto(CANARY_DUNGEON);
  await expect(page.getByRole("heading", { name: "CANARIO-mazmorra", level: 1 })).toBeVisible();
  // F11a: y la luna secreta del calendario
  await page.goto("/w/eldoria/calendario");
  await page.waitForLoadState("networkidle");
  await page.locator("main [data-view] button").first().click();
  await expect(page.locator("main section")).toContainText("Ira CANARIO-6b1d9f3a-luna:");
  // F11b: y el evento oculto de la línea de tiempo
  await page.goto("/w/eldoria/linea");
  await expect(page.locator("main")).toContainText("CANARIO-3d7a9c52-evento");
  const leaks = await leaksSoFar();
  expect(leaks.length).toBeGreaterThan(0);
  expect(leaks.some((leak) => leak.includes("/linea"))).toBe(true);
  expect(leaks.some((leak) => leak.includes("/calendario"))).toBe(true);
  expect(leaks.some((leak) => leak.includes("000000000115"))).toBe(true);
  // F11c: y el evento de la partida Arena (la que Ana no juega) y su banderita: el GM los ve todos
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  await expect(page.locator("main")).toContainText("CANARIO-7e5b1a94-arena");
  await expect(page.locator("main")).toContainText("hoy · Arena");
  expect(leaks.some((leak) => leak.includes("000000000d90"))).toBe(true);
  // F11d: y la misión oculta con su página, y las fechas sugeridas
  await page.goto("/w/eldoria/misiones");
  await expect(page.locator("main")).toContainText("CANARIO-9d4f2a6e-mision");
  expect((await leaksSoFar()).some((leak) => leak.includes("/misiones"))).toBe(true);
});

test("Bruno ve lo de Tork en la página de NPC, pero no lo de Lyra ni lo oculto", async ({
  page,
}) => {
  // Bruno sí puede recibir los CANARIO de Tork: aquí se vigila lo que es de Lyra o del GM.
  // (Los nombres "Verdadera lealtad" y "Trasfondo oscuro" salen también en el código de la app,
  // así que esos se comprueban en la pantalla.)
  const leaksSoFar = watchLeaks(page, [
    "Resistencia del Norte", // valor de la "Verdadera lealtad"
    "Lyra la vio salir", // párrafo revelado a Lyra · Solo de Ana
    "CANARIO-3f6b8d21", // título del panel oculto
    "CANARIO-9c41e7a0", // el párrafo dentro del panel oculto
    // F6.7: la solicitud de Ana (rechazada) y la respuesta del GM: Bruno nunca las ve (K-04)
    "Lyra vio a Vesna hablar",
    "Estaba demasiado lejos",
    "CANARIO-mazmorra", // la mazmorra del canario (solo del GM)
    "CANARIO-conexion", // las conexiones manuales ocultas del grafo (solo del GM)
    "CANARIO-6b1d9f3a", // la luna secreta del calendario (solo del GM)
    "CANARIO-3d7a9c52", // el evento oculto de la línea de tiempo y su carril (solo del GM)
    "CANARIO-9d4f2a6e", // F11d: la misión oculta
    "CANARIO-5c2e8b17", // F11d: la página de «Escoltar…» (a él le llega como «???»)
    "CANARIO-3b8e6f10", // F11d: la página de la misión oculta
    "Cartas para el norte", // F11d: disponible solo en «Solo de Ana», donde él no juega
    "436611", // F11d: las fechas sugeridas de las misiones
    "437123",
  ]);
  await signIn(page, "bruno@wiki.local");
  await page.goto(NPC_PAGE);
  const infobox = page.getByRole("complementary", { name: "Infobox" });
  await expect(page.getByText("Todo el puerto la conoce por su voz de trueno.")).toBeVisible();
  await expect(page.getByText("Tork le debe una mano de cartas")).toBeVisible();
  await expect(infobox).toContainText("100 coronas");
  // F6.2: el backlink desde el bloque privado de su diario, Bruno sí lo ve (es suyo)
  await expect(page.getByRole("region", { name: "Páginas que mencionan esto" })).toContainText(
    "La puerta de la fortaleza",
  );
  await expect(infobox.getByText("Verdadera lealtad")).toHaveCount(0);
  await expect(page.getByText("Trasfondo oscuro")).toHaveCount(0);
  // F6.7: en sus solicitudes ve la suya (seed) y nada de Ana; su campana, nada de Ana
  await page.goto("/w/eldoria/solicitudes");
  await expect(page.getByRole("listitem").filter({ hasText: "contrabandistas" })).toBeVisible();
  await page.getByRole("button", { name: /^Avisos/ }).click();
  await expect(page.getByRole("dialog", { name: "Avisos" })).toBeVisible();
  await page.keyboard.press("Escape");
  // Mazmorras: Bruno (Tork, de «Los Lobos») ve la misma Cripta recortada que Ana; la del canario, 404, y nada de lo oculto
  await page.goto(CANARY_DUNGEON);
  await expect.soft(page.getByText("Página no encontrada"), CANARY_DUNGEON).toBeVisible();
  for (const path of [DUNGEONS_LIST, SEED_DUNGEON]) {
    await page.goto(path);
    await expect.soft(page.getByRole("heading", { level: 1 }), path).toBeVisible();
    expect.soft(await page.content(), path).not.toContain("CANARIO-mazmorra");
  }
  // F11a: y su calendario, sin la luna secreta
  await page.goto("/w/eldoria/calendario");
  await expect(page.getByRole("heading", { name: "Calendario", level: 1 })).toBeVisible();
  await expect.soft(page.locator("main")).not.toContainText("CANARIO-");
  // F11b: su línea de tiempo, sin el evento oculto
  await page.goto("/w/eldoria/linea");
  await expect(page.locator("main")).toContainText("Guerra del Paso");
  // (Bruno juega en Arena: el evento «CANARIO-7e5b1a94-arena» sí le llega; el oculto del GM, no. Y no recibe lo de «Solo de Ana»)
  await expect.soft(page.locator("main")).not.toContainText(/CANARIO-(?!7e5b1a94)/);
  await expect.soft(page.locator("main")).not.toContainText("Lyra vuelve sola");
  // F11d: su diario trae «Escoltar…» (Los Lobos) y nada de «Solo de Ana» ni de lo oculto
  await page.goto("/w/eldoria/misiones");
  await expect(page.locator("main")).toContainText("Escoltar a la Capitana Vesna");
  await expect.soft(page.locator("main")).not.toContainText("Cartas para el norte");
  await expect.soft(page.locator("main")).not.toContainText("CANARIO-9d4f2a6e");
  // F10b: el grafo de Bruno trae lo revelado a todos («Aliados»), nunca las manuales ocultas ni su página huérfana
  await page.goto("/w/eldoria/grafo");
  const brunoCanvas = page.locator("[data-graph-ready]:visible");
  await expect(brunoCanvas).toHaveAttribute("data-graph-ready", "true", { timeout: 45_000 });
  expect
    .soft((await brunoCanvas.getAttribute("data-node-positions")) ?? "")
    .not.toContain(SOLO_CONEXION);
  await page.getByRole("switch", { name: "Ver como lista" }).check();
  const brunoList = page.getByRole("table", { name: "Conexiones entre páginas" });
  await expect(brunoList).toBeVisible();
  await expect.soft(brunoList).not.toContainText("CANARIO-conexion");
  await expect.soft(brunoList).not.toContainText("Nodo solo-conexion");
  await expect.soft(brunoList.getByRole("row").filter({ hasText: "Aliados" })).toHaveCount(1);
  expect(await leaksSoFar()).toEqual([]);
});

test("ordenador compartido: tras cerrar sesión el GM no deja secretos en la pestaña", async ({
  page,
}) => {
  test.setTimeout(120_000);
  // (los enlaces llevan el título y los 8 últimos caracteres del id: /p/el-traidor-…-00000112)
  const secretId = "00000112";
  // Cuenta los CANARIO del documento (si justo está navegando, espera y lo vuelve a leer)
  const canariesInPage = async (): Promise<number> => {
    for (let attempt = 0; ; attempt++) {
      try {
        return ((await page.content()).match(/CANARIO-/g) ?? []).length;
      } catch (error) {
        if (attempt >= 10) throw error;
        await page.waitForLoadState();
        await page.waitForTimeout(200);
      }
    }
  };

  // El GM recorre páginas secretas navegando dentro de la app (sin recargar)
  await signIn(page, "gm@wiki.local");
  await page.locator('a[href="/w/eldoria"]').first().click();
  await openWikiList(page);
  await page.locator(`a[href$="${secretId}"]`).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("CANARIO-");
  await page.getByRole("button", { name: "Cuenta", exact: true }).click();
  await page.locator('a[href="/panel"]').first().click();
  await page.waitForURL("**/panel");

  // Al salir se recarga el documento: Next ya no guarda escondidas las pantallas del GM
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByLabel("Email")).toBeVisible();
  expect(await canariesInPage()).toBe(0);

  // Ana entra en la misma pestaña y va "Atrás" por el historial que dejó el GM: en ningún paso
  // aparece un secreto (cuántos pasos hay depende de cómo Next resuelva cada navegación)
  await signIn(page, "ana@wiki.local");
  expect(await canariesInPage()).toBe(0);
  for (let step = 0; step < 8 && !page.url().endsWith(secretId); step++) {
    // Algunos pasos atrás los resuelve Next dentro de la app y el navegador "aborta" la carga
    await page.goBack({ waitUntil: "commit" }).catch(() => null);
    await page.waitForLoadState();
    expect(await canariesInPage(), page.url()).toBe(0);
  }
});
