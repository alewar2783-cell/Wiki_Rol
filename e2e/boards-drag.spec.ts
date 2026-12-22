import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { center, openContext, openWikiList, PASSWORD, person } from "./helpers";

// Arrastrar tarjetas de la lista de la izquierda a un lienzo: una nueva se pone donde se suelta, una que ya estaba se
// mueve (no se duplica) y las dos siguen en su lugar al recargar. Quien no puede editar no pone ni mueve nada.
test.setTimeout(150_000);
test.use({ actionTimeout: 15_000 });

const TOWN = "Puerto Niebla"; // visible para todos
const FOLDER = "Bestiario";
const TOLERANCE = 12; // píxeles: la tarjeta se centra con una medida estimada

type Point = { x: number; y: number };

async function clientOf(email: string): Promise<SupabaseClient> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) process.loadEnvFile(".env.local");
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  expect(error).toBeNull();
  return client;
}

/** Un lienzo vacío que ven todos (todavía no hay botón para revelarlo). */
async function newBoard(client: SupabaseClient) {
  const world = await client.from("worlds").select("id").eq("slug", "eldoria").single();
  const board = await client
    .from("boards")
    .insert({
      world_id: world.data!.id,
      kind: "canvas",
      name: `Arrastre ${Date.now().toString(36)}`,
      visibility: "all",
    })
    .select("id")
    .single();
  expect(board.error).toBeNull();
  return { worldId: world.data!.id as string, boardId: board.data!.id as string };
}

/** Lo guardado en la base, en orden estable. */
async function saved(client: SupabaseClient, boardId: string) {
  const { data, error } = await client
    .from("board_nodes")
    .select("id, x, y, ref_page_id")
    .eq("board_id", boardId)
    .order("id");
  expect(error).toBeNull();
  return data!;
}

const surface = (page: Page) => page.getByRole("application", { name: "Superficie" });
const node = (page: Page, title: string) =>
  surface(page).getByRole("group", { name: title, exact: true });

/** La tarjeta en la lista de la izquierda, buscada por su nombre. */
async function listCard(page: Page, title: string): Promise<Locator> {
  await openWikiList(page);
  await page.getByRole("textbox", { name: "Buscar en la lista" }).fill(title);
  const link = page
    .getByRole("navigation", { name: "Páginas" })
    .getByRole("link", { name: new RegExp(title) })
    .first();
  await expect(link).toBeVisible();
  return link;
}

/** Arrastra con el ratón, de a poco como una persona, y suelta en ese punto de la pantalla. */
async function dragTo(page: Page, title: string, to: Point) {
  const from = await center(await listCard(page, title));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 12, from.y + 6, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 20 });
  await page.mouse.up();
}

/** Un punto de la superficie, en fracciones de su ancho y su alto. */
async function pointAt(page: Page, fx: number, fy: number): Promise<Point> {
  const box = (await surface(page).boundingBox())!;
  return { x: box.x + box.width * fx, y: box.y + box.height * fy };
}

async function expectAt(locator: Locator, point: Point) {
  await expect
    .poll(async () => {
      const now = await center(locator);
      return Math.max(Math.abs(now.x - point.x), Math.abs(now.y - point.y));
    })
    .toBeLessThan(TOLERANCE);
}

test("arrastrar de la lista al lienzo: la nueva se pone, la repetida se mueve y un jugador no puede", async ({
  browser,
}) => {
  const client = await clientOf("gm@wiki.local");
  const { worldId, boardId } = await newBoard(client);
  const url = `/w/eldoria/tableros/${boardId}`;
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto(url);
  await gm.waitForLoadState("networkidle");

  // Tarjeta nueva: queda centrada donde se soltó
  const first = await pointAt(gm, 0.3, 0.3);
  await dragTo(gm, TOWN, first);
  await expect(node(gm, TOWN)).toHaveCount(1);
  await expectAt(node(gm, TOWN), first);
  await expect.poll(() => saved(client, boardId)).toHaveLength(1);
  await gm.waitForLoadState("networkidle");
  const placed = (await saved(client, boardId))[0]!;

  // Tarjeta repetida, con zoom y desplazamiento: se trae hasta el cursor, sin duplicarla
  await gm.getByRole("button", { name: "Alejar", exact: true }).click();
  await gm.getByRole("button", { name: "Alejar", exact: true }).click();
  const grab = await pointAt(gm, 0.75, 0.2);
  await gm.mouse.move(grab.x, grab.y);
  await gm.mouse.down();
  await gm.mouse.move(grab.x - 90, grab.y + 70, { steps: 8 });
  await gm.mouse.up();
  const second = await pointAt(gm, 0.7, 0.6);
  await dragTo(gm, TOWN, second);
  await expectAt(node(gm, TOWN), second);
  await expect(node(gm, TOWN)).toHaveCount(1);
  await expect
    .poll(async () => (await saved(client, boardId)).map((one) => one.id + (one.x === placed.x)))
    .toEqual([`${placed.id}false`]);

  // Otra más, para comparar posiciones al recargar (el encuadre se vuelve a calcular)
  await dragTo(gm, FOLDER, await pointAt(gm, 0.35, 0.45));
  await expect.poll(() => saved(client, boardId)).toHaveLength(2);
  await gm.waitForLoadState("networkidle");
  const place = (title: string) =>
    node(gm, title).evaluate((element) => [element.style.left, element.style.top]);
  const before = [await place(TOWN), await place(FOLDER)];
  await gm.reload();
  await expect(surface(gm).locator("[data-node]")).toHaveCount(2);
  expect([await place(TOWN), await place(FOLDER)]).toEqual(before);
  await expect(gm.getByRole("main").getByRole("alert")).toHaveCount(0);

  // Lo que se ve de acá en más no cambia nada guardado
  const shownToAll = await client
    .from("board_nodes")
    .update({ visibility: "all" })
    .eq("board_id", boardId);
  expect(shownToAll.error).toBeNull();
  const final = await saved(client, boardId);
  const cannotEdit = async (page: Page) => {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    await expect(surface(page).locator("[data-node]")).toHaveCount(2);
    for (const name of ["Tarjeta", "Nota", "Conectar tarjetas", "Deshacer"])
      await expect(page.getByRole("main").getByRole("button", { name, exact: true })).toHaveCount(
        0,
      );
    // Ni soltar una tarjeta (el panel la abre al lado, como en cualquier pantalla) ni mover las que hay
    const town = await center(node(page, TOWN));
    await page.mouse.move(town.x, town.y);
    await page.mouse.down();
    await page.mouse.move(town.x + 60, town.y + 40, { steps: 6 });
    await page.mouse.up();
    await dragTo(page, TOWN, await pointAt(page, 0.5, 0.8));
    await page.waitForLoadState("networkidle");
    await expect(surface(page).locator("[data-node]")).toHaveCount(2);
    expect(await saved(client, boardId)).toEqual(final);
  };

  // «Ver como…» Lyra: el GM tampoco edita mientras mira como ella
  await openContext(gm, "viewAs");
  const viewAs = gm.getByLabel("Ver como", { exact: true });
  const lyra = await viewAs
    .locator("option", { hasText: "Lyra · Los Lobos" })
    .getAttribute("value");
  await Promise.all([
    gm.waitForResponse((response) => response.request().method() === "POST"),
    viewAs.selectOption(lyra as string),
  ]);
  await expect(gm.getByText("Estás viendo la wiki como")).toBeVisible();
  await cannotEdit(gm);
  await gm.context().close();

  // Ana, jugadora: ni en la pantalla ni hablándole directo a la base
  const ana = await person(browser, "ana@wiki.local");
  await cannotEdit(ana);
  await ana.context().close();
  const direct = await clientOf("ana@wiki.local");
  const inserted = await direct
    .from("board_nodes")
    .insert({ world_id: worldId, board_id: boardId, note: "No debería entrar", x: 0, y: 0 });
  expect(inserted.error).not.toBeNull();
  await direct.from("board_nodes").update({ x: 999 }).eq("board_id", boardId);
  expect(await saved(client, boardId)).toEqual(final);

  await client.from("boards").delete().eq("id", boardId);
});

test("celular (375 px): el lienzo entra en la pantalla y las tarjetas se ponen con el botón", async ({
  browser,
}) => {
  const client = await clientOf("gm@wiki.local");
  const { boardId } = await newBoard(client);
  const gm = await person(browser, "gm@wiki.local");
  await gm.setViewportSize({ width: 375, height: 800 });
  await gm.goto(`/w/eldoria/tableros/${boardId}`);
  await gm.waitForLoadState("networkidle");

  await gm.getByRole("main").getByRole("button", { name: "Tarjeta", exact: true }).click();
  await gm.getByRole("searchbox", { name: "Buscar una tarjeta" }).fill(TOWN);
  await gm
    .getByRole("main")
    .getByRole("button", { name: new RegExp(TOWN) })
    .click();
  await expect(node(gm, TOWN)).toBeVisible();
  await expect.poll(() => saved(client, boardId)).toHaveLength(1);
  const overflow = await gm.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  const card = (await node(gm, TOWN).boundingBox())!;
  expect(card.x).toBeGreaterThanOrEqual(0);
  expect(card.x + card.width).toBeLessThanOrEqual(375);

  await gm.context().close();
  await client.from("boards").delete().eq("id", boardId);
});
