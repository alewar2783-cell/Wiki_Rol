import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { PASSWORD, signIn } from "./helpers";

// Tirar los dados sin internet (T6d, NFR-04c). Lo que importa: cada tirada llega una sola vez, con su hora y la marca «Sin
// conexión»; una privada no la ve el compañero; y un resultado imposible no entra.
const run = Date.now().toString(36);
const WORLD = "e1d00000-0000-4000-8000-000000000001";
const HIDDEN = `Mentir ${run}`;
const FAKE = `Trampa ${run}`;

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
type Row = { source_label: string; created_at: string; offline: boolean; visibility: string };
/** Las que llegaron de este recorrido, como las ve esa persona. */
async function logOf(client: SupabaseClient, since: number) {
  const { data, error } = await client.rpc("get_roll_log", { p_world_id: WORLD });
  expect(error).toBeNull();
  return (data as Row[]).filter((row) => row.offline && Date.parse(row.created_at) >= since);
}

/** Cambia el resultado guardado en el dispositivo, como haría quien sabe programar. */
const cheat = (page: Page, label: string) =>
  page.evaluate(async (wanted) => {
    const done = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await done(indexedDB.open("wiki-tiradas"));
    const store = db.transaction("tiradas", "readwrite").objectStore("tiradas");
    const row = (await done(store.getAll())).find((one) => one.label === wanted);
    await done(store.put({ ...row, dice: [[21]] }));
    db.close();
  }, label);

test("Los dados se tiran en modo avión y llegan una sola vez, con la marca", async ({
  browser,
}, testInfo) => {
  test.setTimeout(180_000);
  const [ana, bruno] = [await clientOf("ana@wiki.local"), await clientOf("bruno@wiki.local")];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await signIn(page, "ana@wiki.local");
  await page.goto("/sin-internet");
  const toggle = page.getByRole("switch", { name: "Mi ficha", exact: true });
  await toggle.click();
  await expect(toggle).toBeEnabled({ timeout: 60_000 });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);

  // Modo avión: un atributo desde la ficha, y dos desde la bandeja
  await context.setOffline(true);
  const since = Date.now();
  await page.goto("/panel");
  await page.getByRole("button", { name: /^Lyra/ }).click();
  await page.getByRole("button", { name: "Tirar STR", exact: true }).first().click();
  const result = page.getByRole("status");
  await expect(result.getByText("Tirar STR")).toBeVisible();
  await expect(result.getByText(/1d20 \+ \d+ · 1d20 \[\d+\] · la ve la partida/)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("ficha.png") });
  await page.getByRole("button", { name: "Inicio", exact: true }).click();
  await page.getByRole("button", { name: "Dados", exact: true }).click();
  await page.getByRole("combobox", { name: "Quién la ve" }).selectOption("private");
  await page.getByRole("textbox", { name: "Fórmula" }).fill("1d20 + @fuerza");
  for (const name of [HIDDEN, FAKE]) {
    await page.getByRole("textbox", { name: "Nombre (opcional)" }).fill(name);
    await page.getByRole("button", { name: "Tirar", exact: true }).click();
    await expect(result.getByText(name)).toBeVisible();
  }
  await expect(page.getByText("Faltan enviar 3 cosas.", { exact: false })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("bandeja.png"), fullPage: true });
  await cheat(page, FAKE);

  // Vuelve internet y la primera respuesta se pierde después de guardarse
  let sends = 0;
  await context.route("**/sin-internet/tiradas", async (route) => {
    sends += 1;
    if (sends > 1) return route.continue();
    await route.fetch();
    await route.abort();
  });
  await context.setOffline(false);
  await expect(page.locator("[data-programa]")).toHaveCount(0);
  await expect.poll(() => sends).toBeGreaterThan(0);
  await page.goto("/sin-internet");
  const refused = page.getByRole("region", { name: "Tiradas sin enviar" });
  await expect(refused.getByRole("listitem")).toHaveCount(1);
  await expect(refused.getByText(FAKE)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("rechazada.png"), fullPage: true });
  expect(sends).toBeGreaterThan(1);

  const mine = await logOf(ana, since);
  expect(mine.map((row) => [row.source_label, row.visibility])).toEqual([
    [HIDDEN, "private"],
    ["Tirar STR", "all"],
  ]);
  expect((await logOf(bruno, since)).map((row) => row.source_label)).toEqual(["Tirar STR"]);

  page.on("dialog", (dialog) => void dialog.accept());
  await refused.getByRole("button", { name: `Borrar: ${FAKE}` }).click();
  await expect(refused).toHaveCount(0);

  // El compañero ve la marca en el registro, sin abrir la tirada
  const other = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const his = await other.newPage();
  await signIn(his, "bruno@wiki.local");
  await his.goto("/w/eldoria");
  const entry = his.locator("summary", { hasText: "Sin conexión" }).first();
  await expect(entry).toContainText("Tirar STR");
  await expect(entry).toContainText(/Sin conexión, \d+\/\d+ \d+:\d+/);
  await his.screenshot({ path: testInfo.outputPath("registro.png") });
  await expect(his.getByText(HIDDEN)).toHaveCount(0);
  await other.close();
  await context.close();
});
