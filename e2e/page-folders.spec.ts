import { expect, type Page, test } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  mapFile,
  openContext,
  openWikiList,
  PASSWORD,
  person,
  playAsLyra,
  tree,
  watchLeaks,
} from "./helpers";

// «Sin agrupar» y lo de adentro de una carpeta (galería o tabla) cuentan y dibujan cosas de muchas páginas a la vez. A un
// jugador no le puede llegar nada de lo oculto: ni el título, ni la imagen, ni una cuenta que cambie cuando el GM lo agrega.
const run = Date.now().toString(36);
const LOOSE = `Farol ${run}`;
const FOLDER = `Archipiélago ${run}`;
const EMPTY = `Bahía ${run}`;
const ISLE = `Isla clara ${run}`;
const SECRET = `Zurcidora${run}`; // en todos los nombres ocultos
const WORLD = "e1d00000-0000-4000-8000-000000000001";

async function gmClient(): Promise<SupabaseClient> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) process.loadEnvFile(".env.local");
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { error } = await client.auth.signInWithPassword({
    email: "gm@wiki.local",
    password: PASSWORD,
  });
  expect(error).toBeNull();
  return client;
}

/** Agrega filas con los permisos del GM; sus ids van puestos. */
async function add(client: SupabaseClient, table: string, rows: object[]) {
  const { error } = await client
    .from(table)
    .insert(rows.map((row) => ({ world_id: WORLD, ...row })));
  expect(error, table).toBeNull();
}

/** Una imagen de verdad en Storage: sin archivo no hay dirección firmada y la prueba no probaría nada. */
async function image(client: SupabaseClient): Promise<string> {
  const id = crypto.randomUUID();
  const path = `${WORLD}/${id}.webp`;
  const { error } = await client.storage
    .from("world-assets")
    .upload(path, mapFile().buffer, { contentType: "image/webp" });
  expect(error).toBeNull();
  await add(client, "assets", [{ id, storage_path: path, mime: "image/webp", size_bytes: 10 }]);
  return id;
}

const loose = (page: Page) => tree(page).getByRole("region", { name: "Sin agrupar" });
const contents = (page: Page) =>
  page.getByRole("region", { name: "Contenido de esta carpeta" }).filter({ visible: true });

/** Lo que dice «Sin agrupar»: su cuenta, los filtros con los suyos y las filas. */
async function looseText(page: Page) {
  await page.goto("/w/eldoria/wiki");
  await openWikiList(page);
  await expect(loose(page).getByRole("link", { name: LOOSE })).toBeVisible();
  return loose(page).innerText();
}

async function folderText(page: Page, id: string) {
  await page.goto(`/w/eldoria/p/${id}`);
  await expect(contents(page)).toBeVisible();
  return contents(page).innerText();
}

test("«Sin agrupar» y las carpetas no le cuentan a un jugador nada oculto", async ({ browser }) => {
  test.setTimeout(120_000);
  const client = await gmClient();
  const [lamp, folder, empty, isle, hidden, inner, tale] = Array.from({ length: 7 }, () =>
    crypto.randomUUID(),
  ) as [string, string, string, string, string, string, string];
  const page = (id: string, title: string, parent: string | null, more: object = {}) => ({
    id,
    title,
    parent_id: parent,
    kind: "page",
    visibility: "all",
    position: "a8",
    ...more,
  });
  await add(client, "pages", [
    page(lamp, LOOSE, null),
    page(folder, FOLDER, null, { kind: "folder" }),
    page(empty, EMPTY, null, { kind: "folder" }),
  ]);
  await add(client, "pages", [page(isle, ISLE, folder)]);

  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  const before = {
    loose: await looseText(ana),
    folder: await folderText(ana, folder),
    empty: await folderText(ana, empty),
  };
  expect(before.folder).toContain(ISLE);
  expect(before.empty).toContain("Todavía no hay páginas aquí.");

  // Todo lo que se agrega ahora está oculto: páginas, y una imagen y un audio dentro de páginas que Ana sí ve
  const [boxImage, textImage] = [await image(client), await image(client)];
  await add(client, "pages", [
    page(hidden, `Costa ${SECRET}`, folder, { kind: "folder", visibility: "gm" }),
    page(inner, `Cala ${SECRET}`, empty, { visibility: "gm" }),
    page(tale, `Cuento ${SECRET}`, null, { visibility: "gm" }),
  ]);
  const block = { visibility: "gm", position: "a0" };
  await add(client, "blocks", [
    { ...block, page_id: lamp, type: "image", content: { asset_id: textImage, caption: SECRET } },
    { ...block, page_id: lamp, type: "audio", content: { title: SECRET }, position: "a1" },
    { ...block, page_id: isle, type: "image", content: { asset_id: textImage, caption: SECRET } },
  ]);
  await add(client, "infobox_images", [
    { page_id: isle, asset_id: boxImage, label: SECRET, position: "a0", visibility: "gm" },
  ]);

  const leaks = watchLeaks(ana, [SECRET, boxImage, textImage, hidden, inner, tale]);
  expect(await looseText(ana)).toBe(before.loose);
  expect(await folderText(ana, folder)).toBe(before.folder);
  expect(await folderText(ana, empty)).toBe(before.empty);
  // La tabla tampoco le dice quién ve cada una ni cuándo cambió
  await ana.goto(`/w/eldoria/p/${folder}`);
  await contents(ana).getByRole("button", { name: "Tabla" }).click();
  await expect(contents(ana).getByRole("columnheader")).toHaveText(["Nombre", "Tipo", "Adentro"]);
  await expect(contents(ana).getByRole("rowheader")).toHaveText([ISLE]);
  // Una página oculta y una que no existe dicen lo mismo
  const missing = async (id: string) => {
    await ana.goto(`/w/eldoria/p/${id}`);
    await expect(ana.getByText("Página no encontrada")).toBeVisible();
    return ana.getByRole("main").innerText();
  };
  expect(await missing(hidden)).toBe(await missing(crypto.randomUUID()));
  // (los ids que Ana escribió a mano vuelven en la dirección: se mira solo el resto)
  expect((await leaks()).filter((one) => !one.includes(`/p/${hidden}`))).toEqual([]);

  // El GM sí lo ve todo, con sus imágenes: lo de arriba no es que la pantalla no lo dibuje
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria/wiki");
  await openWikiList(gm);
  await loose(gm)
    .getByRole("button", { name: /^Audio \(/ })
    .click();
  await expect(loose(gm).getByRole("link", { name: LOOSE })).toBeVisible();
  expect(await folderText(gm, folder)).toContain(SECRET);
  await expect(contents(gm).locator(`[style*="${boxImage}"]`)).toBeVisible();

  // …y con «Ver como…» Lyra, lo mismo que Ana
  await openContext(gm, "viewAs");
  const viewAs = gm.getByLabel("Ver como", { exact: true }).filter({ visible: true });
  const lyra = await viewAs
    .locator("option", { hasText: "Lyra · Los Lobos" })
    .getAttribute("value");
  await viewAs.selectOption(lyra as string);
  await expect(gm.getByText("Estás viendo la wiki como").first()).toBeVisible();
  expect(await folderText(gm, folder)).toBe(before.folder);
  expect(await folderText(gm, empty)).toBe(before.empty);
  await expect(contents(gm).locator("[style*=background-image]")).toHaveCount(0);
  await expect(tree(gm).getByText(SECRET)).toHaveCount(0);

  // Se limpia (y se sale de «Ver como…», que queda en una cookie de este navegador)
  for (const id of [lamp, folder, empty, tale])
    expect((await client.rpc("trash_page", { p_page_id: id })).error).toBeNull();
  await gm.context().close();
  await ana.context().close();
});
