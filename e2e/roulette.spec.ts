import { devices, expect, type Page, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { PASSWORD, person, playAs, playLosLobos, signIn, watchLeaks } from "./helpers";

// La Ruleta de punta a punta: el GM carga su archivo y le da el turno a Ana, que tira desde su celular. A Ana no le
// puede llegar nada del catálogo salvo lo que le tocó: ni las notas del GM, ni el juego, ni una habilidad sacada.
test.setTimeout(150_000);
test.use({ actionTimeout: 15_000 });

const URL = "/w/eldoria/ruleta";
const GAME = "Bolsa zarrapastrosa";
const NOTES = "NOTA-SOLO-GM";
const NEVER = "Rayo nunca visto"; // la única que el GM saca de la bolsa: no puede salir
const LYRA = "e1d00000-0000-4000-8000-0000000000f1";
const LOS_LOBOS = "e1d00000-0000-4000-8000-0000000000d1";

const RANKS = ["F", "E", "D", "C", "B", "A", "S", "SS"];
const file = {
  name: `${GAME}.json`,
  mimeType: "application/json",
  buffer: Buffer.from(
    JSON.stringify([
      ...RANKS.flatMap((rank) =>
        [1, 2, 3].map((n) => ({
          id: `e2e-${rank}-${n}`,
          name: `Prueba ${rank} ${n}`,
          rank,
          actionType: "Activa",
          tags: ["prueba"],
          effect: `Efecto ${rank} ${n}`,
          gmNotes: NOTES,
        })),
      ),
      { id: "e2e-never", name: NEVER, rank: "F", effect: "Nada" },
    ]),
  ),
};

/** La ruleta de «Los Lobos» vacía, con los permisos del GM. */
async function gmClient() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) process.loadEnvFile(".env.local");
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const signed = await client.auth.signInWithPassword({
    email: "gm@wiki.local",
    password: PASSWORD,
  });
  expect(signed.error).toBeNull();
  return client;
}
type Client = Awaited<ReturnType<typeof gmClient>>;

/** Las habilidades de la prueba que están en la ficha de Lyra. */
async function abilities(client: Client): Promise<{ id: string; name: string }[]> {
  const sheet = await client
    .from("character_sheets")
    .select("id")
    .eq("participation_id", LYRA)
    .single();
  const { data, error } = await client.rpc("get_sheet_abilities", { p_sheet_id: sheet.data?.id });
  expect(error).toBeNull();
  const list = (data as { abilities: { id: string; name: string }[] }).abilities;
  return list.filter((one) => one.name.startsWith("Prueba "));
}
const inSheet = async (client: Client) => (await abilities(client)).map((one) => one.name);

async function clean(client: Client) {
  await client.from("roulette_skills").delete().like("key", "e2e-%");
  const row = await client
    .from("roulette_states")
    .select("version, state")
    .eq("playthrough_id", LOS_LOBOS)
    .maybeSingle();
  if (!row.data) return;
  await client.rpc("save_roulette", {
    p_playthrough_id: LOS_LOBOS,
    p_version: row.data.version,
    p_state: {
      ...row.data.state, // las probabilidades quedan
      session: { version: 1, pity: 0, out: {}, history: [] },
      owners: {},
      turn: null,
      last: null,
    },
    p_views: [{ participation: LYRA, view: { state: "none", mine: [] } }],
    p_take: (await abilities(client)).map((one) => one.id),
  });
}

const tab = (gm: Page, name: string) =>
  gm.getByRole("group", { name: "Vistas de la ruleta" }).getByRole("button", { name });
const card = (page: Page) => page.getByRole("dialog", { name: /^Prueba / });

test("el GM da el turno y Ana tira desde su celular sin enterarse de qué más hay", async ({
  browser,
}) => {
  const client = await gmClient();
  await clean(client);

  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
  const ana = await (
    await browser.newContext({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch })
  ).newPage();
  const leaks = watchLeaks(ana, [NOTES, GAME, NEVER]);
  await signIn(ana, "ana@wiki.local");
  await ana.goto("/w/eldoria");
  await ana.waitForLoadState("networkidle");
  await playAs(ana, "Lyra · Los Lobos");
  await ana.goto(URL);
  await expect(ana.getByText("Cuando el GM te deje tirar, aparece acá.")).toBeVisible();

  const gm = await person(browser, "gm@wiki.local");
  await gm.setViewportSize({ width: 1440, height: 900 });
  await playLosLobos(gm);
  await gm.goto(URL);

  try {
    // Un archivo que no es, avisa; el bueno entra entero
    await tab(gm, "Catálogo").click();
    const input = gm.getByLabel("Cargar archivo").and(gm.locator("input"));
    await input.setInputFiles({ ...file, buffer: Buffer.from("{}") });
    await expect(gm.getByText("Ese archivo no es una lista de habilidades")).toBeVisible();
    await input.setInputFiles(file);
    await expect(gm.getByText(`25 habilidades cargadas en «${GAME}».`)).toBeVisible();
    await gm.getByLabel("Buscar habilidad").fill("nunca visto");
    await gm.getByRole("button", { name: "Sacar" }).click();
    await expect(gm.getByText("Fuera de la bolsa")).toBeVisible();

    // Ruleta: el turno le llega solo al celular, tira y las dos pantallas muestran lo mismo
    await tab(gm, "Tirar").click();
    await gm.getByRole("button", { name: "Lyra", exact: true }).first().click();
    await gm.getByRole("button", { name: "Dejar que tire Lyra" }).click();
    await expect(gm.getByText("Esperando a que Lyra tire")).toBeVisible();
    await expect(ana.getByRole("heading", { name: "Te toca tirar" })).toBeVisible();
    expect(await inSheet(client)).toEqual([]);
    await ana.getByRole("button", { name: "Girar" }).click();
    await expect(ana.getByRole("heading", { name: "A ver qué sale" })).toBeVisible();
    await expect(card(ana)).toBeVisible();
    const name = (await card(ana).getAttribute("aria-label")) ?? "";
    await expect(card(gm)).toHaveAttribute("aria-label", name);
    await expect(card(ana)).not.toContainText("Notas del GM");
    await expect(card(gm)).toContainText("Ver notas del GM");
    expect(await inSheet(client)).toEqual([name]);
    await ana.getByRole("button", { name: "Ya está en tu ficha" }).click();
    await expect(ana.getByRole("listitem").filter({ hasText: name })).toBeVisible();
    await gm.getByRole("button", { name: "Queda en la ficha de Lyra" }).click();

    // Cartas: Ana elige una de tres
    await gm.getByRole("button", { name: "Cartas" }).click();
    await gm.getByRole("button", { name: "Dejar que tire Lyra" }).click();
    await ana.getByRole("button", { name: "Repartir" }).click();
    await expect(ana.getByRole("heading", { name: "Elegí una" })).toBeVisible();
    await ana.getByRole("button", { name: "Carta 2", exact: true }).click();
    await expect(card(ana)).toBeVisible();
    const second = (await card(ana).getAttribute("aria-label")) ?? "";
    await ana.getByRole("button", { name: "Elegir esta habilidad" }).click();
    await ana.getByRole("button", { name: "Ya está en tu ficha" }).click();
    await expect(card(gm)).toHaveAttribute("aria-label", second);
    expect((await inSheet(client)).sort()).toEqual([name, second].sort());

    // Devolver la saca de la ficha y de la lista de Ana
    await gm.getByRole("button", { name: "Devolver a la bolsa" }).click();
    await expect(ana.getByRole("listitem").filter({ hasText: second })).toHaveCount(0);
    expect(await inSheet(client)).toEqual([name]);
    await tab(gm, "Repartidas").click();
    await expect(gm.getByRole("listitem").filter({ hasText: name })).toBeVisible();

    // Un turno cancelado no deja nada
    await tab(gm, "Tirar").click();
    await gm.getByRole("button", { name: "Dejar que tire Lyra" }).click();
    await expect(ana.getByRole("heading", { name: "Te toca tirar" })).toBeVisible();
    await gm.getByRole("button", { name: "Cancelar" }).click();
    await expect(ana.getByText("Cuando el GM te deje tirar, aparece acá.")).toBeVisible();

    expect(await leaks()).toEqual([]);
  } finally {
    await clean(client);
  }
});
