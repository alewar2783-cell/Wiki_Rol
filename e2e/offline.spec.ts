import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { PASSWORD, person, playAsLyra, shown, watchLeaks } from "./helpers";

// Leer sin internet (T4, NFR-04c): un jugador prende la opción, visita páginas y las lee en modo avión. Lo que más importa es
// lo que NO queda en el dispositivo: nada con la opción apagada, nada al cerrar sesión y nada que el GM volvió a ocultar.
const run = Date.now().toString(36);
const WORLD = "e1d00000-0000-4000-8000-000000000001";
const VESNA = "e1d00000-0000-4000-8000-000000000115"; // la ve Ana, con partes ocultas (CANARIO-…)
const HIDDEN = "e1d00000-0000-4000-8000-000000000112"; // solo del GM
const FOLDER = "e1d00000-0000-4000-8000-000000000101";
const TORK_JOURNAL = "e1d00000-0000-4000-8000-000000000132"; // una sección de diario que Ana ve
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

type Saved = { id: string; version: string; title: string; bytes: number };

/** Lo que hay guardado en el dispositivo (sin crear la base si no existe). */
const stored = (page: Page) =>
  page.evaluate(async () => {
    const wait = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const exists = (await indexedDB.databases()).some((one) => one.name === "wiki-sin-internet");
    if (!exists) return { on: false, copies: [] };
    const db = await wait(indexedDB.open("wiki-sin-internet"));
    const tx = db.transaction(["copias", "estado"], "readonly");
    const [copies, state] = await Promise.all([
      wait(tx.objectStore("copias").getAll()),
      wait(tx.objectStore("estado").get("state")),
    ]);
    db.close();
    return { on: state !== undefined, copies };
  }) as Promise<{ on: boolean; copies: Saved[] }>;

const titles = async (page: Page) => (await stored(page)).copies.map((copy) => copy.title).sort();

test("Leer sin internet: guarda lo visitado, no lo oculto, y no deja nada al cerrar sesión", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const client = await clientOf("gm@wiki.local");
  const [lamp, isle, lampText] = [randomUUID(), randomUUID(), randomUUID()];
  const [LAMP, ISLE] = [`Faro ${run}`, `Isla ${run}`];
  const pages = await client.from("pages").insert([
    { id: lamp, world_id: WORLD, title: LAMP, kind: "page", visibility: "all", position: "a8" },
    { id: isle, world_id: WORLD, title: ISLE, kind: "page", visibility: "all", position: "a9" },
  ]);
  expect(pages.error).toBeNull();
  const block = { world_id: WORLD, page_id: lamp, type: "paragraph" };
  const hiddenBlock = randomUUID();
  const blocks = await client.from("blocks").insert([
    {
      ...block,
      id: lampText,
      content: rich(`Luz verde ${HTML}`),
      position: "a0",
      visibility: "all",
    },
    { ...block, id: hiddenBlock, content: rich(SECRET), position: "a1", visibility: "gm" },
  ]);
  expect(blocks.error).toBeNull();

  const ana = await person(browser, "ana@wiki.local");
  const leaks = watchLeaks(ana, ["CANARIO-", SECRET]);
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await expect
    .poll(() => ana.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);

  // Con la opción apagada no se pide ni se guarda nada
  const asked: string[] = [];
  ana.on("request", (request) => {
    if (/\/copia\/|\/sin-internet\//.test(request.url())) asked.push(request.url());
  });
  await ana.goto(`/w/eldoria/p/${lamp}`);
  await expect(shown(ana).getByRole("heading", { name: LAMP, level: 1 })).toBeVisible();
  await ana.waitForLoadState("networkidle");
  expect(await stored(ana)).toEqual({ on: false, copies: [] });
  expect(asked).toEqual([]);

  // Al prenderla se guarda la página abierta, y después las que visita
  await ana.getByRole("button", { name: "Cuenta", exact: true }).click();
  const toggle = ana.getByRole("switch", { name: "Guardar páginas para leer sin internet" });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => titles(ana)).toEqual([LAMP]);
  // Se espera cada una: irse de la página antes de que baje la copia corta la descarga
  await ana.goto(`/w/eldoria/p/${isle}`);
  await expect.poll(() => titles(ana)).toEqual([LAMP, ISLE].sort());
  await ana.goto(`/w/eldoria/p/${VESNA}`);
  await expect.poll(() => titles(ana)).toEqual(["Capitana Vesna", LAMP, ISLE].sort());
  const { copies } = await stored(ana);
  expect(JSON.stringify(copies)).not.toMatch(/CANARIO-/);

  // Lo que no se copia responde igual que lo que no existe: oculta, carpeta, diario, ficha; y todo, para el GM
  const answer = async (page: Page, id: string) => {
    const response = await page.request.get(`/w/eldoria/copia/${id}`);
    return [response.status(), await response.text(), response.headers()["cache-control"]];
  };
  const missing = await answer(ana, randomUUID());
  expect(missing).toEqual([404, "", "private, no-store"]);
  // Una ficha que Ana sí ve: tampoco se copia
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
  for (const id of [HIDDEN, FOLDER, TORK_JOURNAL, sheetPage])
    expect(await answer(ana, id)).toEqual(missing);
  const gm = await person(browser, "gm@wiki.local");
  expect(await answer(gm, lamp)).toEqual(missing);

  // Cambiar algo oculto no mueve la versión, y «oculta» y «no existe» se comprueban igual
  const edited = await client
    .from("blocks")
    .update({ content: rich(`${SECRET} otra vez`) })
    .eq("id", hiddenBlock);
  expect(edited.error).toBeNull();
  const lampVersion = copies.find((copy) => copy.id === lamp)!.version;
  const invented = randomUUID();
  const check = await ana.request.post("/sin-internet/comprobar", {
    data: {
      copies: [
        { id: lamp, version: lampVersion },
        { id: HIDDEN, version: "x" },
        { id: invented, version: "x" },
      ],
    },
  });
  expect(await check.json()).toMatchObject({
    valid: [lamp],
    changed: [],
    gone: [HIDDEN, invented],
  });

  // Modo avión: la página pedida se abre directo, como texto, y desde la lista se abren las demás
  await ana.context().setOffline(true);
  // Por la dirección linda, la que muestra la barra (T11), y por la que lleva el código
  await ana.goto("/w/eldoria/p/capitana-vesna");
  await expect(ana.getByRole("heading", { name: "Capitana Vesna", level: 1 })).toBeVisible();
  await expect(ana).toHaveTitle("Capitana Vesna · Sin conexión");
  await ana.goto(`/w/eldoria/p/${lamp}`);
  await expect(ana.getByRole("heading", { name: LAMP, level: 1 })).toBeVisible();
  await expect(ana.getByText(`Luz verde ${HTML}`)).toBeVisible();
  await expect(ana.getByText(/^Copia del /)).toBeVisible();
  await expect(ana.locator("img")).toHaveCount(0);
  await expect(ana).toHaveTitle(`${LAMP} · Sin conexión`);
  await ana.getByRole("button", { name: "Páginas guardadas" }).click();
  await expect(ana.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
  await expect(ana.getByRole("listitem")).toHaveCount(3);
  await ana.getByRole("button", { name: new RegExp(ISLE) }).click();
  await expect(ana.getByRole("heading", { name: ISLE, level: 1 })).toBeVisible();

  // Mientras tanto el GM oculta una y cambia otra: al volver la conexión, una desaparece y la otra se actualiza
  const hide = await client.from("pages").update({ visibility: "gm" }).eq("id", isle);
  expect(hide.error).toBeNull();
  const change = await client
    .from("blocks")
    .update({ content: rich("Luz roja") })
    .eq("id", lampText);
  expect(change.error).toBeNull();
  // Un aviso «online» antes de que la red ande no saca a nadie de lo que está leyendo
  await ana.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(ana.getByRole("heading", { name: ISLE, level: 1 })).toBeVisible();
  await ana.context().setOffline(false);
  // El lector recarga la página real, que ahora está oculta: desde ese 404 también se borra la copia
  await expect(ana.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  await expect.poll(() => titles(ana)).toEqual(["Capitana Vesna", LAMP]);
  await expect.poll(async () => JSON.stringify(await stored(ana))).toContain("Luz roja");

  // Cerrar sesión: no queda nada, y sin internet no hay nada que abrir
  await ana.goto("/w/eldoria");
  await ana.waitForLoadState("networkidle");
  await ana.getByRole("button", { name: "Cuenta", exact: true }).click();
  await ana.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(ana.getByLabel("Email")).toBeVisible();
  expect(await stored(ana)).toEqual({ on: false, copies: [] });
  await ana.context().setOffline(true);
  await ana.goto(`/w/eldoria/p/${lamp}`);
  await expect(ana.getByText("Esta página no está guardada en este dispositivo.")).toBeVisible();
  await expect(ana.getByRole("heading", { name: "Páginas guardadas" })).toBeHidden();
  await ana.context().setOffline(false);

  expect(await leaks()).toEqual([]);
});
