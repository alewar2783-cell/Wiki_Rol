import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { type BrowserContext, chromium, expect, type Page, test } from "@playwright/test";
import { PASSWORD, signIn, watchLeaks } from "./helpers";

// Escribir el diario sin internet (T6b, NFR-04c), con un navegador que se cierra y se vuelve a abrir de verdad. Lo que importa:
// el texto no se pierde ni se duplica, y no lo ve quien no debe (un compañero, u otra cuenta en el mismo celular).
const run = Date.now().toString(36);
const WORLD = "e1d00000-0000-4000-8000-000000000001";
const TORK = "e1d00000-0000-4000-8000-0000000000f3"; // el personaje de Bruno en Los Lobos
const LYRA = "e1d00000-0000-4000-8000-0000000000f1"; // el de Ana, en la misma partida
const TITLE = `La torre ${run}`;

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

const text = (value: string, bold = false) => ({
  type: "text",
  text: value,
  ...(bold ? { marks: [{ type: "bold" }] } : {}),
});
const rich = (...content: object[]) => ({
  rich: { type: "doc", content: [{ type: "paragraph", content }] },
});

type Row = { type: string; content: unknown; visibility: string };
/** Los bloques de un capítulo tal como los lee esa persona: «visibilidad tipo texto». */
async function readBlocks(client: SupabaseClient, pageId: string): Promise<string[]> {
  const { data, error } = await client.rpc("get_page_blocks", { p_page_id: pageId });
  expect(error).toBeNull();
  const words = (node: unknown): string => {
    const one = node as { text?: string; content?: unknown[]; rich?: unknown };
    return (
      one.text ?? [...(one.content ?? []), ...(one.rich ? [one.rich] : [])].map(words).join("")
    );
  };
  return (data as Row[]).map((row) => `${row.visibility} ${row.type} ${words(row.content)}`);
}

/** Cuántas cosas hay sin enviar en el dispositivo, de cualquier cuenta. */
const waiting = (page: Page) =>
  page.evaluate(async () => {
    const known = await indexedDB.databases();
    if (!known.some((one) => one.name === "wiki-sin-enviar")) return 0;
    const wait = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await wait(indexedDB.open("wiki-sin-enviar"));
    const count = await wait(db.transaction("envios").objectStore("envios").count());
    db.close();
    return count;
  });

async function openSignOut(page: Page) {
  await page.goto("/panel");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Cuenta", exact: true }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
}

test("El diario se escribe en modo avión y llega una sola vez", async ({}, testInfo) => {
  test.setTimeout(240_000);
  const { baseURL } = testInfo.project.use;
  // (con un nombre corto: la carpeta del test, en Windows, no deja lugar para lo que guarda el navegador)
  const profile = resolve("test-results", `perfil-${run}`);
  const launch = (offline = false): Promise<BrowserContext> =>
    chromium.launchPersistentContext(profile, { ...(baseURL ? { baseURL } : {}), offline });

  // Bruno tiene un capítulo compartido con Ana: un párrafo con negrita y otro que va a cambiar en la web
  const bruno = await clientOf("bruno@wiki.local");
  const ana = await clientOf("ana@wiki.local");
  const created = await bruno.rpc("create_journal_entry", {
    p_participation_id: TORK,
    p_title: TITLE,
  });
  expect(created.error).toBeNull();
  const chapter = created.data as string;
  const shared = await bruno.rpc("share_journal_entry", { p_page_id: chapter, p_with: [LYRA] });
  expect(shared.error).toBeNull();
  const [boldId, clashId] = [randomUUID(), randomUUID()];
  const block = { world_id: WORLD, page_id: chapter, type: "paragraph" };
  const words = await bruno.from("blocks").insert([
    { ...block, id: boldId, position: "a0", content: rich(text("El "), text("dragón", true)) },
    { ...block, id: clashId, position: "a1", content: rich(text("Son tres")) },
  ]);
  expect(words.error).toBeNull();

  let context = await launch();
  let page = context.pages()[0] ?? (await context.newPage());
  await signIn(page, "bruno@wiki.local");
  await page.goto("/sin-internet");
  const toggle = page.getByRole("switch", { name: "Mi diario" });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(toggle).toBeEnabled({ timeout: 60_000 });
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);

  // Modo avión: una nota nueva, dos párrafos cambiados y el capítulo seguido
  await context.setOffline(true);
  await page.goto("/w/eldoria/diario");
  await page.getByRole("button", { name: "Escribir una nota" }).click();
  await page.getByRole("textbox", { name: "Nota nueva" }).fill(`Nota ${run}`);
  await page.getByRole("button", { name: "Listo" }).click();
  await expect(page.getByText("Falta enviar 1 cosa.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(`^${TITLE}`) }).click();
  await page.getByRole("button", { name: "Cambiar lo escrito" }).click();
  for (const [before, after] of [
    ["El dragón", "El dragón despierta"],
    ["Son tres", "Son cuatro"],
  ] as const) {
    await page.getByRole("button", { name: `Cambiar: ${before}`, exact: true }).click();
    await expect(page.getByText("Lo leen también los compañeros", { exact: false })).toBeVisible();
    await page.getByRole("textbox", { name: "Cambiar el párrafo" }).fill(after);
    await page.getByRole("button", { name: "Listo" }).click();
  }
  await page.getByRole("button", { name: "Seguir escribiendo" }).click();
  const more = page.getByRole("textbox", { name: "Seguir este capítulo" });
  await more.fill("# Arriba\n- cuerda");
  await expect.poll(() => waiting(page)).toBe(4);

  // Se cierra el navegador sin tocar «Listo», y al abrirlo está todo
  await context.close();
  context = await launch(true);
  page = context.pages()[0] ?? (await context.newPage());
  await page.goto("/w/eldoria/diario");
  await expect(page.getByText("Faltan enviar 4 cosas.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(`^${TITLE}`) }).click();
  await expect(page.getByText("Sin conexión · 4 sin enviar")).toBeVisible();
  await expect(page.getByText("El dragón despierta")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Arriba" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("capitulo.png"), fullPage: true });

  // Mientras tanto, en la web el segundo párrafo cambió
  const changed = await bruno
    .from("blocks")
    .update({ content: rich(text("Son dos")) })
    .eq("id", clashId);
  expect(changed.error).toBeNull();

  // Vuelve internet a mitad de una frase: no se pierde ni se va de la pantalla hasta terminar
  await page.getByRole("button", { name: "Seguir escribiendo" }).click();
  await page.getByRole("textbox", { name: "Seguir este capítulo" }).fill("Y a mitad de");
  // La primera respuesta de cada envío se pierde después de guardarse: se repite y no se duplica
  const lost = new Set<string>();
  let sends = 0;
  await context.route("**/sin-internet/enviar", async (route) => {
    sends += 1;
    const { id } = route.request().postDataJSON() as { id: string };
    if (lost.has(id)) return route.continue();
    lost.add(id);
    await route.fetch();
    await route.abort();
  });
  await context.setOffline(false);
  await expect(page.getByText("Volvió internet.", { exact: false })).toBeVisible();
  await page.getByRole("textbox", { name: "Seguir este capítulo" }).fill("Y a mitad de una frase");
  await page.getByRole("button", { name: "Listo" }).click();
  await expect(page.locator("[data-programa]")).toHaveCount(0);
  await expect
    .poll(
      async () => {
        await page.goto("/panel");
        await page.waitForLoadState("networkidle");
        return waiting(page);
      },
      { timeout: 90_000 },
    )
    .toBe(0);
  expect(lost.size).toBe(5);
  expect(sends).toBeGreaterThanOrEqual(10);

  const nota = `private paragraph Nota ${run}`;
  const after = await readBlocks(bruno, chapter);
  expect(after[2]).toMatch(
    /^private paragraph Escrito sin conexión, \d+\/\d+ \d\d:\d\dSon cuatro$/,
  );
  expect(after.toSpliced(2, 1)).toEqual([
    "all paragraph El dragón despierta",
    "all paragraph Son dos",
    // en el orden en que se escribió: la nota de esa noche va a este mismo capítulo, el último
    nota,
    "private heading_1 Arriba",
    "private bulleted_item cuerda",
    "private paragraph Y a mitad de una frase",
  ]);
  const kept = await bruno.from("blocks").select("content").eq("id", boldId).single();
  expect(kept.data!.content).toEqual(rich(text("El "), text("dragón", true), text(" despierta")));
  // Ana, que lee ese capítulo, no ve nada de lo agregado
  expect((await readBlocks(ana, chapter)).map((one) => one.replace(/^null /, ""))).toEqual([
    "paragraph El dragón despierta",
    "paragraph Son dos",
  ]);

  // Cerrar sesión con algo sin enviar: se avisa, se puede volver atrás, y queda para esa cuenta
  await context.unroute("**/sin-internet/enviar");
  await context.setOffline(true);
  await page.goto("/w/eldoria/diario");
  await page.getByRole("button", { name: "Escribir una nota" }).click();
  await page.getByRole("textbox", { name: "Nota nueva" }).fill(`Secreto ${run}`);
  await page.getByRole("button", { name: "Listo" }).click();
  await expect(page.getByText("Falta enviar 1 cosa.", { exact: false })).toBeVisible();
  await context.route("**/sin-internet/enviar", (route) => route.abort());
  await context.setOffline(false);
  await expect(page.locator("[data-programa]")).toHaveCount(0);
  await openSignOut(page);
  const dialog = page.getByRole("dialog", { name: "Falta enviar algo" });
  await expect(dialog.getByText("Queda 1 cosa sin enviar guardada en este celular.")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("cerrar-sesion.png") });
  await dialog.getByRole("button", { name: "No cerrar sesión" }).click();
  await expect(dialog).toHaveCount(0);
  await openSignOut(page);
  await dialog.getByRole("button", { name: "Cerrar sesión y dejarlas" }).click();
  await expect(page.getByLabel("Email")).toBeVisible();

  // Sin sesión, y con otra cuenta, no hay ni rastro: ni sin internet, ni en la pantalla, ni al cerrar sesión
  await context.setOffline(true);
  await page.goto("/w/eldoria/diario");
  await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
  await expect(page.getByText(/enviar|Secreto/)).toHaveCount(0);
  await context.setOffline(false);
  await expect(page.locator("[data-programa]")).toHaveCount(0);
  await context.unroute("**/sin-internet/enviar");
  await signIn(page, "ana@wiki.local");
  const leaks = watchLeaks(page);
  await page.goto("/sin-internet");
  await expect(page.getByRole("switch", { name: "Mi diario" })).toBeEnabled();
  await expect(page.getByText(/Sin enviar|Secreto/)).toHaveCount(0);
  expect(await leaks()).toEqual([]);
  expect(await waiting(page)).toBe(1);
  await openSignOut(page);
  await expect(page.getByLabel("Email")).toBeVisible();

  // Vuelve Bruno: se envía solo, aunque ya no guarde nada en el dispositivo
  await signIn(page, "bruno@wiki.local");
  await expect.poll(() => waiting(page)).toBe(0);
  expect(await readBlocks(bruno, chapter)).toContain(`private paragraph Secreto ${run}`);
  await context.close();
});
