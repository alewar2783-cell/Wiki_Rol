import { resolve } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { type BrowserContext, chromium, expect, type Page, test } from "@playwright/test";
import { PASSWORD, signIn, watchLeaks } from "./helpers";

// Cambiar la ficha sin internet (T6c, NFR-04c), con un navegador que se cierra y se vuelve a abrir de verdad. Lo que importa: los
// cambios esperan a que el jugador los confirme, llegan una sola vez, se suman a lo que cambió el GM y nada delata lo oculto.
const run = Date.now().toString(36);
const LYRA = "e1d00000-0000-4000-8000-0000000000f1"; // el personaje de Ana en Los Lobos
const ROPE = `Cuerda ${run}`;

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
async function call(client: SupabaseClient, name: string, args: object) {
  const { data, error } = await client.rpc(name, args);
  expect(error).toBeNull();
  return data as unknown;
}
type Sheet = { fields: { id: string; key: string; value: Record<string, unknown> }[] };
type Items = { items: { id: string; name: string; quantity: number; equipped: boolean }[] };

/** Abre la ficha guardada, desde la pantalla de inicio de la app sin conexión. */
async function openSaved(page: Page) {
  await page.getByRole("button", { name: /^Lyra/ }).click();
  await expect(page.getByRole("heading", { name: "Lyra", level: 1 })).toBeVisible();
}

/** Entra con Ana, prende «Mi ficha» y espera a que esté guardada. */
async function saveSheet(page: Page) {
  await signIn(page, "ana@wiki.local");
  await page.goto("/sin-internet");
  const toggle = page.getByRole("switch", { name: "Mi ficha", exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(toggle).toBeEnabled({ timeout: 60_000 });
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
}

test("La ficha se cambia en modo avión y llega una sola vez, al confirmar", async ({}, testInfo) => {
  test.setTimeout(240_000);
  const { baseURL } = testInfo.project.use;
  const profile = resolve("test-results", `perfil-ficha-${run}`);
  const launch = (offline = false): Promise<BrowserContext> =>
    chromium.launchPersistentContext(profile, {
      ...(baseURL ? { baseURL } : {}),
      viewport: { width: 390, height: 844 },
      offline,
    });

  const [gm, ana] = [await clientOf("gm@wiki.local"), await clientOf("ana@wiki.local")];
  const found = await ana
    .from("character_sheets")
    .select("id")
    .eq("participation_id", LYRA)
    .single();
  const of = { p_sheet_id: found.data!.id as string };
  const fields = async () => ((await call(gm, "get_sheet", of)) as Sheet).fields;
  const field = async (key: string) => (await fields()).find((one) => one.key === key)!;
  const change = (id: string, value: object) =>
    call(gm, "change_sheet_field", { p_field_id: id, p_value: value });
  const items = async () => ((await call(ana, "get_sheet_items", of)) as Items).items;
  const [vida, mana, clase] = [await field("vida"), await field("mana"), await field("clase")];
  await change(vida.id, { current: 7 });
  await change(clase.id, { text: "Exploradora" });

  let context = await launch();
  let page = context.pages()[0] ?? (await context.newPage());
  await saveSheet(page);

  // Modo avión: pierde 5 de vida, gasta maná, cambia un texto y agrega un objeto que se equipa
  await context.setOffline(true);
  await page.goto("/panel");
  await openSaved(page);
  await page.getByRole("button", { name: "Cambiar: Recursos" }).click();
  await page.getByRole("textbox", { name: "Cuánto sumar o restar a Vida", exact: true }).fill("5");
  await page.getByRole("button", { name: "Restar a Vida", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Vida", exact: true })).toHaveValue("2");
  await page.getByRole("button", { name: "Restar a Maná", exact: true }).click();
  await page.screenshot({ path: testInfo.outputPath("cambiar.png"), fullPage: true });
  await page.getByRole("button", { name: "Cambiar: Identidad" }).click();
  const nick = page.getByRole("textbox", { name: "Clase", exact: true });
  await nick.fill("Maga");
  await nick.blur();
  await page.getByRole("button", { name: "Inventario" }).click();
  await page.getByRole("button", { name: "Agregar objeto" }).click();
  await page.getByRole("textbox", { name: "Nombre" }).fill(ROPE);
  await page.getByRole("textbox", { name: "Cantidad" }).fill("3");
  await page.screenshot({ path: testInfo.outputPath("objeto.png"), fullPage: true });
  await page.getByRole("button", { name: "Listo" }).click();
  await page.locator("summary", { hasText: ROPE }).click();
  await page.getByRole("button", { name: `Restar a ${ROPE}: Cantidad` }).click();
  await page.getByRole("button", { name: "Equipar", exact: true }).click();
  await expect(page.getByText("Cambios sin enviar (5)")).toBeVisible();

  // Se cierra el navegador, y al abrirlo está todo
  await context.close();
  context = await launch(true);
  await context.setOffline(true); // (también para el service worker)
  page = context.pages()[0] ?? (await context.newPage());
  await page.goto("/panel");
  await expect(page.getByText("Hiciste 5 cambios en tu ficha.", { exact: false })).toBeVisible();
  await openSaved(page);
  await page.getByText("Cambios sin enviar (5)").click();
  for (const line of [
    "Vida: −5",
    "Maná: −1",
    "Clase: Maga",
    `Agregaste ${ROPE} × 2`,
    `${ROPE} (equipado): sí`,
  ])
    await expect(page.getByText(line, { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("lista.png"), fullPage: true });

  // Mientras tanto, en la web: el GM la cura 2, cambia el mismo texto y oculta el maná
  await change(vida.id, { current: 9 });
  await change(clase.id, { text: "Bruja" });
  await call(gm, "set_sheet_field_hidden", { p_field_id: mana.id, p_hidden: true });

  try {
    // Vuelve internet: nada se envía solo; avisa que falta confirmar
    let sends = 0;
    await context.route("**/sin-internet/cambios", async (route) => {
      sends += 1;
      if (sends > 1) return route.continue();
      // La primera respuesta se pierde después de aplicarse
      await route.fetch();
      await route.abort();
    });
    await context.setOffline(false);
    await expect(page.locator("[data-programa]")).toHaveCount(0);
    await page.goto("/panel");
    await expect(page.getByText("Hiciste 5 cambios en tu ficha", { exact: false })).toBeVisible();
    expect((await field("vida")).value.current).toBe(9);
    expect(sends).toBe(0);
    const leaks = watchLeaks(page);
    await page.getByRole("link", { name: "Revisar" }).click();
    const list = page.getByRole("region", { name: "Cambios de tu ficha" });
    await expect(list.getByText("Lo de la web: Bruja")).toBeVisible();
    await expect(list.getByRole("button", { name: /^Aplicar/ })).toBeDisabled();
    await list.getByRole("radio", { name: "Lo tuyo: Maga" }).check();
    await page.screenshot({ path: testInfo.outputPath("confirmar.png"), fullPage: true });
    await list.getByRole("button", { name: "Aplicar 5 cambios" }).click();
    await expect(list.getByText("No hubo respuesta.", { exact: false }).first()).toBeVisible();

    // Se repite solo: cada cosa está una vez, y lo que el GM ocultó no dice por qué no se pudo
    await page.reload();
    await expect(list.getByText("No se pudo aplicar", { exact: true })).toHaveCount(1);
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(list.getByText("Maná: −1")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("no-se-pudo.png"), fullPage: true });
    expect(sends).toBe(2);
    expect((await field("vida")).value.current).toBe(4);
    expect((await field("clase")).value.text).toBe("Maga");
    expect((await field("mana")).value.current).toBe(mana.value.current);
    expect((await items()).filter((one) => one.name === ROPE)).toMatchObject([
      { quantity: 2, equipped: true },
    ]);
    expect(await leaks()).toEqual([]);

    await list.getByRole("button", { name: "Sacar: Maná: −1" }).click();
    await expect(list).toHaveCount(0);
  } finally {
    await call(gm, "set_sheet_field_hidden", { p_field_id: mana.id, p_hidden: false });
    await change(vida.id, vida.value);
    await change(clase.id, { text: clase.value.text ?? "" });
    for (const one of await items())
      if (one.name === ROPE) await call(ana, "delete_sheet_item", { p_item_id: one.id });
  }
  await context.close();
});

test("Usar una habilidad sin internet gasta una sola vez, sobre lo que el GM cambió", async ({
  browser,
}, testInfo) => {
  test.setTimeout(180_000);
  const [gm, ana] = [await clientOf("gm@wiki.local"), await clientOf("ana@wiki.local")];
  const found = await ana
    .from("character_sheets")
    .select("id")
    .eq("participation_id", LYRA)
    .single();
  const of = { p_sheet_id: found.data!.id as string };
  const mana = async () =>
    ((await call(gm, "get_sheet", of)) as Sheet).fields.find((one) => one.key === "mana")!;
  const abilities = async () =>
    (
      (await call(ana, "get_sheet_abilities", of)) as {
        abilities: { id: string; name: string; costs: unknown[] }[];
      }
    ).abilities;
  const before = await mana();
  const setMana = (current: number) =>
    call(gm, "change_sheet_field", { p_field_id: before.id, p_value: { current } });
  await setMana(5);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const bolt = `Rayo ${run}`;
  try {
    await saveSheet(page);
    await context.setOffline(true);
    await page.goto("/panel");
    await openSaved(page);
    await page.getByRole("button", { name: "Habilidades", exact: true }).click();
    await page.locator("summary", { hasText: "Chispa" }).click();
    await page.getByRole("button", { name: "Usar Chispa" }).click();
    await page.getByRole("button", { name: "Agregar habilidad" }).click();
    await page.getByRole("textbox", { name: "Nombre" }).fill(bolt);
    await page.getByRole("button", { name: "Agregar costo" }).click();
    await page.getByRole("combobox", { name: "Qué se gasta" }).selectOption({ label: "Maná" });
    await page.getByRole("textbox", { name: "Cuánto se gasta" }).fill("3");
    await page.getByRole("button", { name: "Listo" }).click();
    await page.locator("summary", { hasText: bolt }).click();
    await page.getByRole("button", { name: `Usar ${bolt}` }).click();
    await page.getByText("Cambios sin enviar (3)").click();
    for (const line of ["Usaste Chispa", `Agregaste ${bolt}`, `Usaste ${bolt}`])
      await expect(page.getByText(line, { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("habilidades.png"), fullPage: true });

    // El GM le deja 3: alcanza para Chispa, y la otra quedaría en −1
    await setMana(3);
    await context.setOffline(false);
    await expect(page.locator("[data-programa]")).toHaveCount(0);
    await page.goto("/sin-internet");
    const list = page.getByRole("region", { name: "Cambios de tu ficha" });
    await list.getByRole("button", { name: "Aplicar 3 cambios" }).click();
    const accept = list.getByRole("checkbox", { name: /Dejaría algo por debajo de 0/ });
    await expect(accept).toBeVisible();
    expect((await mana()).value.current).toBe(2);
    await page.screenshot({ path: testInfo.outputPath("bajo-cero.png"), fullPage: true });
    await accept.check();
    await list.getByRole("button", { name: "Aplicar el cambio" }).click();
    await expect(page.getByText("Listo, tu ficha está al día.")).toBeVisible();
    expect((await mana()).value.current).toBe(-1);
    expect((await abilities()).filter((one) => one.name === bolt)).toMatchObject([
      { costs: [{ kind: "resource", key: "mana", amount: 3 }] },
    ]);
  } finally {
    await call(gm, "change_sheet_field", { p_field_id: before.id, p_value: before.value });
    for (const one of await abilities())
      if (one.name === bolt) await call(ana, "delete_sheet_ability", { p_id: one.id });
    await context.close();
  }
});
