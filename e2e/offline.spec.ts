import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { mapFile, openContext, PASSWORD, person, playAsLyra, shown, watchLeaks } from "./helpers";

// Usar sin internet (T4 y T6a, NFR-04c): un jugador elige qué guardar y lo lee en modo avión. Lo que más importa es lo que NO
// queda en el dispositivo: nada con todo apagado, nada al cerrar sesión, nada de lo que apaga y nada que el GM ocultó.
const run = Date.now().toString(36);
const WORLD = "e1d00000-0000-4000-8000-000000000001";
const VESNA = "e1d00000-0000-4000-8000-000000000115"; // la ve Ana, con partes ocultas (CANARIO-…)
const HIDDEN = "e1d00000-0000-4000-8000-000000000112"; // solo del GM
const FOLDER = "e1d00000-0000-4000-8000-000000000101";
const TORK_JOURNAL = "e1d00000-0000-4000-8000-000000000132"; // una sección de diario que Ana ve
const LYRA_IN_LOBOS = "e1d00000-0000-4000-8000-0000000000f1";
const SECRET = `Zurcidora${run}`;
const HTML = `<img src=x onerror="document.title='ejecutado'">`;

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

const rich = (text: string) => ({
  rich: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
});

type Saved = { id: string; version: string; title: string; bytes: number; visited?: boolean };
type Device = {
  on: boolean;
  copies: Saved[];
  own: string[];
  images: number;
  pictures: string[];
};
const EMPTY: Device = { on: false, copies: [], own: [], images: 0, pictures: [] };

/** Lo que hay guardado en el dispositivo (sin crear la base si no existe). */
const stored = (page: Page) =>
  page.evaluate(async (empty) => {
    const wait = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const exists = (await indexedDB.databases()).some((one) => one.name === "wiki-sin-internet");
    if (!exists) return empty;
    const db = await wait(indexedDB.open("wiki-sin-internet"));
    const tx = db.transaction([...db.objectStoreNames], "readonly");
    const all = (name: string) =>
      db.objectStoreNames.contains(name) ? wait(tx.objectStore(name).getAll()) : [];
    const [copies, own, images, state] = await Promise.all([
      all("copias"),
      all("propio"),
      all("imagenes"),
      wait(tx.objectStore("estado").get("state")),
    ]);
    db.close();
    const kinds = own.map((row: { kind: string }) => row.kind).sort();
    const pictures = images.map((row: { id: string }) => row.id);
    return { on: state !== undefined, copies, own: kinds, images: images.length, pictures };
  }, EMPTY) as Promise<Device>;

const titles = async (page: Page) => (await stored(page)).copies.map((copy) => copy.title).sort();

/** Prende o apaga algo en «Usar sin internet» y espera a que termine de guardar o de borrar. */
async function flip(toggle: Locator, on: boolean) {
  await expect(toggle).toHaveAttribute("aria-checked", String(!on));
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", String(on));
  await expect(toggle).toBeEnabled({ timeout: 60_000 });
}

const openOffline = async (page: Page) => {
  await page.getByRole("button", { name: "Cuenta", exact: true }).click();
  await page.getByRole("link", { name: "Guardar para usar sin internet" }).click();
  await expect(page.getByRole("heading", { name: "Usar sin internet", level: 1 })).toBeVisible();
};

const workerReady = (page: Page) =>
  expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

/** Vuelve internet: la app sin conexión se da cuenta sola y abre la página de verdad. */
async function backOnline(page: Page) {
  await page.context().setOffline(false);
  await expect(page.locator("[data-programa]")).toHaveCount(0);
}

const signOut = async (page: Page) => {
  await page.goto("/w/eldoria");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Cuenta", exact: true }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.getByLabel("Email")).toBeVisible();
};

/** Dos secciones, cada una con sus páginas, y algo que solo ve el GM en la primera. */
async function prepareWiki(client: SupabaseClient, tag = run) {
  const ids = {
    section: randomUUID(),
    other: randomUUID(),
    secretSection: randomUUID(),
    lamp: randomUUID(),
    isle: randomUUID(),
    cave: randomUUID(),
    secret: randomUUID(),
    inSecret: randomUUID(),
    lampText: randomUUID(),
    hiddenBlock: randomUUID(),
  };
  const names = {
    section: `Costa ${tag}`,
    other: `Montaña ${tag}`,
    lamp: `Faro ${tag}`,
    isle: `Isla ${tag}`,
    cave: `Cueva ${tag}`,
    inSecret: `Suelta ${tag}`,
  };
  const base = { world_id: WORLD, visibility: "all", position: "a8" };
  const folder = { ...base, kind: "folder" };
  const page = { ...base, kind: "page", parent_id: ids.section };
  const folders = await client.from("pages").insert([
    { ...folder, id: ids.section, title: names.section },
    { ...folder, id: ids.other, title: names.other },
    { ...folder, id: ids.secretSection, title: `${SECRET} sección`, visibility: "gm" },
  ]);
  expect(folders.error).toBeNull();
  const pages = await client.from("pages").insert([
    { ...page, id: ids.lamp, title: names.lamp },
    { ...page, id: ids.isle, title: names.isle, position: "a9" },
    { ...page, id: ids.secret, title: `${SECRET} página`, visibility: "gm" },
    { ...page, id: ids.cave, title: names.cave, parent_id: ids.other },
    { ...page, id: ids.inSecret, title: names.inSecret, parent_id: ids.secretSection },
  ]);
  expect(pages.error).toBeNull();
  const block = { world_id: WORLD, page_id: ids.lamp, type: "paragraph" };
  const blocks = await client.from("blocks").insert([
    {
      ...block,
      id: ids.lampText,
      content: rich(`Luz verde ${HTML}`),
      position: "a0",
      visibility: "all",
    },
    { ...block, id: ids.hiddenBlock, content: rich(SECRET), position: "a1", visibility: "gm" },
  ]);
  expect(blocks.error).toBeNull();
  return { ids, names };
}

test("Wiki por secciones: guarda lo tildado, no lo oculto, y no deja nada al cerrar sesión", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const client = await clientOf("gm@wiki.local");
  const { ids, names } = await prepareWiki(client);

  const ana = await person(browser, "ana@wiki.local");
  const leaks = watchLeaks(ana, ["CANARIO-", SECRET]);
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await workerReady(ana);

  // Con todo apagado no se pide ni se guarda nada
  const asked: string[] = [];
  ana.on("request", (request) => {
    if (/\/copia\/|\/sin-internet\/./.test(request.url())) asked.push(request.url());
  });
  await ana.goto(`/w/eldoria/p/${ids.lamp}`);
  await expect(shown(ana).getByRole("heading", { name: names.lamp, level: 1 })).toBeVisible();
  await ana.waitForLoadState("networkidle");
  expect(await stored(ana)).toEqual(EMPTY);
  expect(asked).toEqual([]);

  // La pantalla: todo apagado (la ficha, si se guarda, viene con imágenes), sin rastro de lo oculto, y mirar los tamaños no guarda nada
  await openOffline(ana);
  for (const toggle of await ana.getByRole("switch", { name: /^(?!Con imágenes: Mi ficha)/ }).all())
    await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(ana.getByRole("switch", { name: "Páginas visitadas" })).toHaveCount(0);
  await expect(ana.getByRole("switch", { name: new RegExp(SECRET) })).toHaveCount(0);
  const section = ana.getByRole("switch", { name: names.section });
  // Dos páginas: la que solo ve el GM no se cuenta
  await expect(ana.getByText(/^2 páginas · [\d.,]+ KB$/).first()).toBeVisible({ timeout: 60_000 });
  expect(await stored(ana)).toEqual(EMPTY);

  await flip(section, true);
  expect(await titles(ana)).toEqual([names.lamp, names.isle].sort());
  expect(JSON.stringify(await stored(ana))).not.toMatch(new RegExp(`CANARIO-|${SECRET}`));
  await expect(ana.getByText("Páginas: 2 de 1000")).toBeVisible();

  // Lo que no se copia responde igual que lo que no existe: oculta, carpeta, diario, ficha; y todo, para el GM
  const answer = async (page: Page, path: string) => {
    const response = await page.request.get(`/w/eldoria/copia/${path}`);
    return [response.status(), await response.text(), response.headers()["cache-control"]];
  };
  const missing = await answer(ana, randomUUID());
  expect(missing).toEqual([404, "", "private, no-store"]);
  // Una ficha que Ana sí ve: como página de la wiki, tampoco se copia
  const anaClient = await clientOf("ana@wiki.local");
  const sheets = await anaClient
    .from("character_sheets")
    .select("page_id")
    .not("page_id", "is", null);
  const seen = await anaClient
    .from("pages")
    .select("id")
    .in(
      "id",
      (sheets.data ?? []).map((row) => row.page_id as string),
    );
  const sheetPage = seen.data?.[0]?.id as string;
  expect(sheetPage).toBeTruthy();
  for (const id of [HIDDEN, FOLDER, TORK_JOURNAL, sheetPage, ids.secret])
    expect(await answer(ana, id)).toEqual(missing);
  // Una página no hereda de su carpeta (S-01): esta se ve, y su copia no dice que la carpeta existe
  const [status, loose] = await answer(ana, ids.inSecret);
  expect(status).toBe(200);
  expect(loose).not.toMatch(new RegExp(`${SECRET}|${ids.secretSection}`));
  // Una sección oculta, una inventada y una página que no es sección: iguales
  for (const id of [ids.secretSection, randomUUID(), ids.lamp])
    expect(await answer(ana, `seccion/${id}`)).toEqual(missing);

  // El GM guarda lo que él ve, con lo secreto marcado; diarios, no
  const gm = await person(browser, "gm@wiki.local");
  const [gmStatus, whole] = await answer(gm, ids.lamp);
  expect(gmStatus).toBe(200);
  expect(whole).toMatch(new RegExp(`"text":"${SECRET}[^}]*"secret":true`));
  const diaries = await gm.request.get("/sin-internet/diario");
  expect(await diaries.json()).toMatchObject({ copies: [] });

  // Cambiar algo oculto no mueve la versión, y «oculta» y «no existe» se comprueban igual
  const edited = await client
    .from("blocks")
    .update({ content: rich(`${SECRET} otra vez`) })
    .eq("id", ids.hiddenBlock);
  expect(edited.error).toBeNull();
  const version = (await stored(ana)).copies.find((copy) => copy.id === ids.lamp)!.version;
  const invented = randomUUID();
  const check = await ana.request.post("/sin-internet/comprobar", {
    data: {
      copies: [
        { id: ids.lamp, version },
        { id: HIDDEN, version: "x" },
        { id: invented, version: "x" },
      ],
    },
  });
  expect(await check.json()).toMatchObject({
    valid: [ids.lamp],
    changed: [],
    gone: [HIDDEN, invented],
  });
  const lost = await ana.request.post("/sin-internet/comprobar", {
    data: { pages: [ids.lamp, HIDDEN, invented] },
  });
  expect(await lost.json()).toMatchObject({ gone: [HIDDEN, invented] });

  // Modo avión: una página de la sección tildada se abre directo, como texto; la de la otra sección no está
  await ana.context().setOffline(true);
  await ana.goto(`/w/eldoria/p/${ids.cave}`);
  await expect(ana.getByText("Esta página no está guardada en este dispositivo.")).toBeVisible();
  await expect(ana.getByText(names.cave)).toHaveCount(0);
  await ana.getByRole("button", { name: "Wiki", exact: true }).click();
  await expect(ana.getByRole("listitem")).toHaveCount(2);
  await ana.getByRole("searchbox", { name: "Buscar por título" }).fill("FARO");
  await expect(ana.getByRole("listitem")).toHaveCount(1);
  await ana.goto(`/w/eldoria/p/${ids.lamp}`);
  await expect(ana.getByRole("heading", { name: names.lamp, level: 1 })).toBeVisible();
  await expect(ana.getByText(`Luz verde ${HTML}`)).toBeVisible();
  await expect(ana.getByText(/^Copia del /)).toBeVisible();
  await expect(ana.locator("img")).toHaveCount(0);
  await expect(ana).toHaveTitle(`${names.lamp} · Sin conexión`);
  await ana.getByRole("button", { name: "Páginas guardadas" }).click();
  await expect(ana.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
  await ana.getByRole("button", { name: new RegExp(names.isle) }).click();
  await expect(ana.getByRole("heading", { name: names.isle, level: 1 })).toBeVisible();

  // Mientras tanto el GM oculta una y cambia otra: al volver la conexión, una desaparece y la otra se actualiza
  const hide = await client.from("pages").update({ visibility: "gm" }).eq("id", ids.isle);
  expect(hide.error).toBeNull();
  const change = await client
    .from("blocks")
    .update({ content: rich("Luz roja") })
    .eq("id", ids.lampText);
  expect(change.error).toBeNull();
  // Un aviso «online» antes de que la red ande no saca a nadie de lo que está leyendo
  await ana.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(ana.getByRole("heading", { name: names.isle, level: 1 })).toBeVisible();
  await ana.context().setOffline(false);
  // El lector recarga la página real, que ahora está oculta: desde ese 404 también se borra la copia
  await expect(ana.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  await expect.poll(() => titles(ana)).toEqual([names.lamp]);
  await expect.poll(async () => JSON.stringify(await stored(ana))).toContain("Luz roja");

  // Cerrar sesión: no queda nada, y sin internet no hay nada que abrir
  await signOut(ana);
  expect(await stored(ana)).toEqual(EMPTY);
  await ana.context().setOffline(true);
  await ana.goto(`/w/eldoria/p/${ids.lamp}`);
  await expect(ana.getByText("Esta página no está guardada en este dispositivo.")).toBeVisible();
  await expect(ana.getByRole("listitem")).toHaveCount(0);
  await ana.context().setOffline(false);

  expect(await leaks()).toEqual([]);
});

test("Una wiki armada con páginas se guarda, y lo oculto no se nombra ni suma", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const client = await clientOf("gm@wiki.local");
  const ids = {
    port: randomUUID(),
    dock: randomUUID(),
    crane: randomUUID(),
    secretTop: randomUUID(),
    temple: randomUUID(),
    altar: randomUUID(),
    lonely: randomUUID(),
    orphan: randomUUID(),
  };
  const names = {
    port: `Puerto ${run}`,
    dock: `Muelle ${run}`,
    crane: `Grúa ${run}`,
    temple: `Templo ${run}`,
    altar: `Altar ${run}`,
    lonely: `Ermita ${run}`,
    orphan: `Brújula ${run}`,
  };
  const page = { world_id: WORLD, visibility: "all", position: "a8", kind: "page" };
  const add = async (rows: object[]) => {
    const { error } = await client.from("pages").insert(rows);
    expect(error).toBeNull();
  };
  // Sin una sola carpeta: arriba hay páginas, y una oculta que tiene visibles adentro
  await add([
    { ...page, id: ids.port, title: names.port },
    { ...page, id: ids.lonely, title: names.lonely },
    { ...page, id: ids.secretTop, title: `${SECRET} arriba`, visibility: "gm" },
  ]);
  await add([
    { ...page, id: ids.dock, title: names.dock, parent_id: ids.port },
    { ...page, id: ids.temple, title: names.temple, parent_id: ids.secretTop },
    { ...page, id: ids.orphan, title: names.orphan, parent_id: ids.secretTop },
  ]);
  await add([
    { ...page, id: ids.crane, title: names.crane, parent_id: ids.dock },
    { ...page, id: ids.altar, title: names.altar, parent_id: ids.temple },
  ]);

  // Una imagen que ven todos y otra que solo ve el GM, en la misma página
  const picture = async (visibility: string) => {
    const id = randomUUID();
    const path = `${WORLD}/${id}.webp`;
    const file = mapFile().buffer;
    const upload = await client.storage
      .from("world-assets")
      .upload(path, file, { contentType: "image/webp" });
    expect(upload.error).toBeNull();
    const asset = await client.from("assets").insert({
      id,
      world_id: WORLD,
      storage_path: path,
      mime: "image/webp",
      size_bytes: file.length,
      width: 1200,
      height: 800,
    });
    expect(asset.error).toBeNull();
    const block = await client.from("blocks").insert({
      world_id: WORLD,
      page_id: ids.crane,
      type: "image",
      content: { asset_id: id, caption: visibility === "gm" ? SECRET : `Postal ${run}` },
      position: visibility === "gm" ? "a1" : "a0",
      visibility,
    });
    expect(block.error).toBeNull();
    return id;
  };
  const [postcard, secretPicture] = [await picture("all"), await picture("gm")];

  const ana = await person(browser, "ana@wiki.local");
  const leaks = watchLeaks(ana, ["CANARIO-", SECRET, ids.secretTop, secretPicture]);
  type Part = {
    pages: { id: string; group?: { id: string; title: string } }[];
    next: string | null;
  };
  /** Todas las páginas de una sección, como las pide la pantalla para calcular el tamaño. */
  const section = async (id: string) => {
    const pages: Part["pages"] = [];
    let after: string | null = null;
    do {
      const answer = await ana.request.get(
        `/w/eldoria/copia/seccion/${id}${after ? `?desde=${after}` : ""}`,
      );
      expect(answer.status()).toBe(200);
      const part = (await answer.json()) as Part;
      pages.push(...part.pages);
      after = part.next;
    } while (after);
    // (dentro de una tanda el orden no está prometido)
    return pages.sort((a, b) => (a.id < b.id ? -1 : 1));
  };
  const LOOSE = `sueltas-${WORLD}`;
  const WHOLE = `toda-${WORLD}`;
  const idsOf = (pages: Part["pages"]) => pages.map((one) => one.id);
  const port = await section(ids.port);
  expect(idsOf(port)).toEqual([ids.port, ids.dock, ids.crane].sort());
  // Lo visible dentro de lo oculto es una más de arriba: sección si tiene otras adentro, suelta si no
  expect(idsOf(await section(ids.temple))).toEqual([ids.temple, ids.altar].sort());
  const loose = await section(LOOSE);
  expect(idsOf(loose)).toEqual(expect.arrayContaining([ids.lonely, ids.orphan]));
  const whole = await section(WHOLE);
  expect(idsOf(whole)).toEqual(expect.arrayContaining(idsOf([...port, ...loose])));
  expect(whole.find((one) => one.id === ids.crane)?.group).toEqual({
    id: ids.port,
    title: names.port,
  });
  expect(whole.find((one) => one.id === ids.orphan)).not.toHaveProperty("group");
  // La oculta de arriba responde como una inventada, y «sueltas» de otro mundo también
  for (const id of [ids.secretTop, randomUUID(), `sueltas-${randomUUID()}`])
    expect((await ana.request.get(`/w/eldoria/copia/seccion/${id}`)).status()).toBe(404);

  // Antes de bajar, cuánto van a ocupar las imágenes: la oculta no está
  const measured = await ana.request.get(`/w/eldoria/copia/seccion/${ids.port}?medir=1`);
  const weighed = ((await measured.json()) as { pages: { images: { id: string }[] }[] }).pages;
  expect(weighed.flatMap((one) => one.images.map(({ id }) => id))).toEqual([postcard]);

  // Agregar páginas ocultas, sueltas o dentro de una sección, no cambia ni una cuenta ni un tamaño
  await add([
    { ...page, id: randomUUID(), title: `${SECRET} suelta`, visibility: "gm" },
    {
      ...page,
      id: randomUUID(),
      title: `${SECRET} adentro ${"x".repeat(100)}`,
      visibility: "gm",
      parent_id: ids.port,
    },
  ]);
  expect(await section(ids.port)).toEqual(port);
  expect(await section(LOOSE)).toEqual(loose);

  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await workerReady(ana);
  await openOffline(ana);
  const toggle = (name: string) => ana.getByRole("switch", { name, exact: true });
  const row = (name: string) => toggle(name).locator("xpath=..");
  await expect(row(names.port)).toContainText("3 páginas");
  await expect(row(names.temple)).toContainText("2 páginas");
  await expect(toggle(names.lonely)).toHaveCount(0);
  await expect(ana.getByRole("switch", { name: new RegExp(SECRET) })).toHaveCount(0);

  await flip(toggle(names.port), true);
  expect(await titles(ana)).toEqual([names.port, names.dock, names.crane].sort());
  // Sin imágenes, hasta que se prende la llave; y solo la que ve
  expect((await stored(ana)).pictures).toEqual([]);
  const withImages = toggle("Con imágenes: Wiki");
  await expect(withImages.locator("xpath=..")).toContainText(/1 imagen, unos [\d.,]+ KB/, {
    timeout: 120_000,
  });
  await flip(withImages, true);
  expect((await stored(ana)).pictures).toEqual([postcard]);
  // «Toda la wiki» suma lo que falta, y las demás quedan incluidas
  await toggle("Toda la wiki").click();
  await expect(toggle("Toda la wiki")).toBeEnabled({ timeout: 180_000 });
  await expect(toggle("Toda la wiki")).toHaveAttribute("aria-checked", "true");
  await expect(toggle(names.port)).toBeDisabled();
  await expect(row(names.port)).toContainText("Incluida en «Toda la wiki»");
  expect(await titles(ana)).toEqual(
    expect.arrayContaining([names.crane, names.altar, names.lonely, names.orphan]),
  );
  expect(JSON.stringify(await stored(ana))).not.toMatch(
    new RegExp(`CANARIO-|${SECRET}|${ids.secretTop}|${secretPicture}`),
  );

  // Modo avión: se abre una página de la wiki, y la lista las agrupa por sección
  await ana.context().setOffline(true);
  await ana.goto(`/w/eldoria/p/${ids.crane}`);
  await expect(ana.getByRole("heading", { name: names.crane, level: 1 })).toBeVisible();
  await expect(ana.getByRole("img", { name: `Postal ${run}` })).toBeVisible();
  await expect(ana.getByRole("img")).toHaveCount(1);
  await ana.getByRole("button", { name: "Páginas guardadas" }).click();
  const group = (name: string) => ana.getByRole("region", { name, exact: true });
  await expect(group(names.port).getByRole("listitem")).toHaveCount(3);
  await expect(group("Páginas sueltas").getByText(names.orphan)).toBeVisible();
  await expect(ana.getByText(new RegExp(SECRET))).toHaveCount(0);
  await ana.context().setOffline(false);
  expect(await leaks()).toEqual([]);
});

test("El GM descarga su wiki y las fichas: se abren al instante, y con «Ver como…» no", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const { ids, names } = await prepareWiki(await clientOf("gm@wiki.local"), `gm${run}`);
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  await openOffline(gm);
  await expect(gm.getByText(/incluye los secretos/)).toBeVisible();
  await expect(gm.getByRole("switch", { name: "Mi diario" })).toHaveCount(0);
  await flip(gm.getByRole("switch", { name: names.section, exact: true }), true);
  await flip(gm.getByRole("switch", { name: "Fichas de los personajes", exact: true }), true);
  expect((await stored(gm)).own).toContain("sheet");
  const sheets = (await (await gm.request.get("/sin-internet/ficha")).json()) as {
    copies: { name: string; path: string; readOnly?: boolean }[];
  };
  expect(sheets.copies.every((copy) => copy.readOnly)).toBe(true);
  const lyra = sheets.copies.find((copy) => copy.name === "Lyra")!;

  // Con el servidor demorado, la copia se lee enseguida y después la reemplaza la página de verdad
  const SLOW = 5_000;
  await gm.route(/\/w\/eldoria\/(p|fichas)\//, async (route) => {
    const headers = route.request().headers();
    if (headers.rsc && !headers["next-router-prefetch"])
      await new Promise((resolve) => setTimeout(resolve, SLOW));
    await route.continue().catch(() => {});
  });
  const preview = gm.locator("[data-saved-copy]").filter({ visible: true });
  const from = async (path: string, link: string) => {
    await gm.goto(path);
    await gm.waitForLoadState("networkidle");
    // La lista de personajes no va en un <article>: se busca en el panel a la vista
    await gm
      .getByRole("main")
      .filter({ visible: true })
      .getByRole("link", { name: link })
      .first()
      .click({ timeout: 20_000 });
  };
  await from(`/w/eldoria/p/${ids.section}`, names.lamp);
  await expect(preview.getByRole("heading", { name: names.lamp, level: 1 })).toBeVisible({
    timeout: SLOW - 1_500,
  });
  await expect(preview.getByText("No lo ven todos los jugadores").first()).toBeVisible();
  await expect(preview).toHaveCount(0);
  await expect(shown(gm).getByRole("heading", { name: names.lamp, level: 1 })).toBeVisible();
  await from("/w/eldoria/personajes", "Lyra");
  await expect(preview.getByRole("heading", { name: "Lyra", level: 1 })).toBeVisible({
    timeout: SLOW - 1_500,
  });
  await expect(preview).toHaveCount(0);

  // Mirando como un personaje, la copia del GM no aparece ni un momento
  await gm.goto("/w/eldoria");
  await openContext(gm, "viewAs");
  const viewAs = gm.getByLabel("Ver como", { exact: true });
  const asLyra = await viewAs
    .locator("option", { hasText: "Lyra · Los Lobos" })
    .getAttribute("value");
  await viewAs.selectOption(asLyra);
  await expect(gm.getByText("Estás viendo la wiki como").first()).toBeVisible();
  await gm.goto(`/w/eldoria/p/${ids.section}`);
  await gm.waitForLoadState("networkidle");
  await gm.evaluate(() => {
    const seen = window as unknown as { copies: number };
    seen.copies = 0;
    new MutationObserver(() => {
      seen.copies += document.querySelectorAll("[data-saved-copy]").length;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await shown(gm).getByRole("link", { name: names.lamp }).first().click();
  await expect(shown(gm).getByRole("heading", { name: names.lamp, level: 1 })).toBeVisible();
  expect(await gm.evaluate(() => (window as unknown as { copies: number }).copies)).toBe(0);
  await expect(shown(gm).getByText(SECRET)).toHaveCount(0);

  // Sin internet: la página con sus marcas, y la ficha solo para leer
  await workerReady(gm);
  await gm.context().setOffline(true);
  await gm.goto(`/w/eldoria/p/${ids.lamp}`);
  await expect(gm.getByText("No lo ven todos los jugadores").first()).toBeVisible();
  await gm.goto(lyra.path);
  await expect(gm.getByRole("heading", { name: "Lyra", level: 1 })).toBeVisible();
  await expect(gm.getByRole("button", { name: /^(Editar|Tirar)/ })).toHaveCount(0);
  await gm.context().setOffline(false);
});

test("Mi ficha y mi diario: se abren en modo avión, y apagarlos borra lo suyo", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  // Un retrato de verdad, más grande que el tope: tiene que llegar achicado
  const client = await clientOf("gm@wiki.local");
  const portrait = randomUUID();
  const storagePath = `${WORLD}/${portrait}.webp`;
  const file = mapFile().buffer;
  const upload = await client.storage
    .from("world-assets")
    .upload(storagePath, file, { contentType: "image/webp" });
  expect(upload.error).toBeNull();
  const asset = await client.from("assets").insert({
    id: portrait,
    world_id: WORLD,
    storage_path: storagePath,
    mime: "image/webp",
    size_bytes: file.length,
  });
  expect(asset.error).toBeNull();
  const lyra = await client.from("characters").select("id").eq("name", "Lyra").single();
  const face = await client.rpc("set_character_portrait", {
    p_character_id: lyra.data!.id,
    p_asset_id: portrait,
  });
  expect(face.error).toBeNull();

  const ana = await person(browser, "ana@wiki.local");
  const leaks = watchLeaks(ana);
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await workerReady(ana);

  // Un capítulo en el diario de Lyra
  await ana.goto("/w/eldoria/diario");
  const open = ana.getByRole("button", { name: "Abrir mi diario" });
  const journal = ana.getByRole("heading", { name: "Diario de Lyra · Los Lobos", level: 1 });
  await expect(open.or(journal)).toBeVisible();
  await ana.waitForLoadState("networkidle");
  if (await open.isVisible()) await open.click();
  await expect(journal).toBeVisible({ timeout: 15_000 });
  const journalPath = new URL(ana.url()).pathname;
  const anaClient = await clientOf("ana@wiki.local");
  const chapter = `Capítulo ${run}`;
  const created = await anaClient.rpc("create_journal_entry", {
    p_participation_id: LYRA_IN_LOBOS,
    p_title: chapter,
  });
  expect(created.error).toBeNull();
  const chapterId = created.data as string;
  const words = await anaClient.from("blocks").insert({
    world_id: WORLD,
    page_id: chapterId,
    type: "paragraph",
    content: rich(`Cruzamos el puente ${run}`),
    position: "a0",
  });
  expect(words.error).toBeNull();

  await ana.goto("/sin-internet");
  await flip(ana.getByRole("switch", { name: "Mi ficha", exact: true }), true);
  await flip(ana.getByRole("switch", { name: "Mi diario" }), true);
  expect(await stored(ana)).toMatchObject({ on: true, copies: [], own: ["journal", "sheet"] });
  expect((await stored(ana)).images).toBeGreaterThan(0);

  // Los números de la ficha, como se ven en la web
  const own = await ana.request.get("/sin-internet/ficha");
  const { copies } = (await own.json()) as { copies: { name: string; path: string }[] };
  const sheetPath = copies.find((copy) => copy.name === "Lyra")!.path;

  await ana.context().setOffline(true);
  await ana.goto(sheetPath);
  await expect(ana.getByRole("heading", { name: "Lyra", level: 1 })).toBeVisible();
  const image = ana.getByRole("img", { name: "Lyra" });
  await expect(image).toBeVisible();
  expect(
    await image.evaluate((one: HTMLImageElement) => [one.naturalWidth, one.naturalHeight]),
  ).toEqual([1000, 667]);
  await expect(ana.locator("dd").first()).not.toBeEmpty();
  // Con la letra del tema, que se guardó junto con la ficha
  const letters = () =>
    ana.evaluate(() =>
      [...document.fonts].filter((one) => one.status === "loaded").map((one) => one.family),
    );
  await expect.poll(letters).toContainEqual(expect.stringMatching(/letra /));

  await ana.goto(journalPath);
  await ana.getByRole("button", { name: new RegExp(chapter) }).click();
  await expect(ana.getByRole("heading", { name: chapter, level: 1 })).toBeVisible();
  await expect(ana.getByText(`Cruzamos el puente ${run}`)).toBeVisible();
  // Recargar abre el mismo capítulo, por su dirección
  await ana.reload();
  await expect(ana.getByRole("heading", { name: chapter, level: 1 })).toBeVisible();
  await backOnline(ana);

  // Apagar un interruptor borra lo suyo y deja lo otro
  await ana.goto("/sin-internet");
  await flip(ana.getByRole("switch", { name: "Mi ficha", exact: true }), false);
  expect(await stored(ana)).toMatchObject({ on: true, own: ["journal"], images: 0 });
  await flip(ana.getByRole("switch", { name: "Mi diario" }), false);
  expect(await stored(ana)).toEqual(EMPTY);

  expect(await leaks()).toEqual([]);
});

test("Quien usaba la opción de la T4 conserva sus páginas y puede apagarla", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  // El dispositivo como lo dejó la T4: la base en su versión 1, con la cuenta y nada más
  const account = "aaaaaaaa-0000-4000-8000-000000000002";
  await ana.evaluate(
    (id) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("wiki-sin-internet", 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore("copias", { keyPath: "id" });
          request.result.createObjectStore("estado").put({ account: id }, "state");
        };
        request.onsuccess = () => {
          request.result.close();
          resolve();
        };
        request.onerror = () => reject(request.error);
      }),
    account,
  );
  await ana.goto(`/w/eldoria/p/${VESNA}`);
  await expect.poll(() => titles(ana)).toEqual(["Capitana Vesna"]);
  expect(JSON.stringify(await stored(ana))).not.toContain("CANARIO-");

  // Por la dirección linda, la que muestra la barra (T11)
  await workerReady(ana);
  await ana.context().setOffline(true);
  await ana.goto("/w/eldoria/p/capitana-vesna");
  await expect(ana).toHaveTitle("Capitana Vesna · Sin conexión");
  await backOnline(ana);

  await ana.goto("/sin-internet");
  const visits = ana.getByRole("switch", { name: "Páginas visitadas" });
  await expect(visits).toHaveAttribute("aria-checked", "true");
  await expect(visits).toBeEnabled();
  await visits.click();
  await expect(visits).toHaveCount(0);
  expect(await stored(ana)).toEqual(EMPTY);
});
