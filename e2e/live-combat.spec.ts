import { devices, expect, type Page, test } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { PASSWORD, person, playAs, playLosLobos, signIn, watchLeaks } from "./helpers";

// Combate en vivo de punta a punta: el GM en una pantalla grande y Ana en su celular, a la vez. Un enemigo oculto con un
// nombre inventado actúa de verdad, y a Ana no le puede llegar ni su nombre ni ningún número de los demás.
test.setTimeout(150_000);
test.use({ actionTimeout: 15_000 });

const URL = "/w/eldoria/combate";
const SECRET = "Zarrapastroso";
const HP = 8741; // la vida del enemigo visible: tampoco puede llegarle, ni entera ni ya golpeada
// Cuatro cifras sueltas salen por azar en un id o en el código de Next: se buscan como viaja un dato
const MARKERS = [
  SECRET,
  ...[HP, HP - 7, HP - 3].flatMap((hp) => [`:${hp},`, `:${hp}}`, `${hp} / `]),
];
const LYRA = "e1d00000-0000-4000-8000-0000000000f1";
const LOS_LOBOS = "e1d00000-0000-4000-8000-0000000000d1";

/** La ficha del seed es de D&D: se le agregan los dos dados que usa Rolleandou. Con los permisos del GM, no de más. */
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

async function prepare(client: SupabaseClient) {
  const world = await client.from("worlds").select("id").eq("slug", "eldoria").single();
  const sheet = await client
    .from("character_sheets")
    .select("id, sheet_fields ( id, key, module_id )")
    .eq("participation_id", LYRA)
    .single();
  expect(sheet.error).toBeNull();
  const fields = sheet.data!.sheet_fields as { id: string; key: string; module_id: string }[];
  const strength = fields.find((one) => one.key === "fuerza")!;
  for (const [key, label, notation] of [
    ["combate_v", "V de combate", "1d20"],
    ["combate_dmg", "DMG de combate", "1d8"],
  ] as const) {
    let id = fields.find((one) => one.key === key)?.id;
    if (!id) {
      const added = await client.rpc("add_sheet_field", {
        p_module_id: strength.module_id,
        p_key: key,
        p_label: label,
        p_kind: "dice",
      });
      expect(added.error).toBeNull();
      id = added.data as string;
    }
    const saved = await client.rpc("change_sheet_field", {
      p_field_id: id,
      p_value: { notation },
    });
    expect(saved.error).toBeNull();
  }
  const life = fields.find((one) => one.key === "vida")!;
  await client.rpc("change_sheet_field", { p_field_id: life.id, p_value: { current: 10 } });
  await setSystem(client, world.data!.id, "rolleandou");
  return { worldId: world.data!.id as string, lifeId: life.id };
}

async function setSystem(client: SupabaseClient, worldId: string, system: string) {
  const { error } = await client.rpc("set_world_combat_settings", {
    p_world_id: worldId,
    p_system: system,
    p_stat_map:
      system === "none"
        ? {}
        : { v: "combate_v", precision: "combate_v", dmg: "combate_dmg", f: "combate_dmg" },
  });
  expect(error).toBeNull();
}

const life = async (client: SupabaseClient, id: string) =>
  (
    (await client.from("sheet_fields").select("value").eq("id", id).single()).data?.value as {
      current: number;
    }
  ).current;

const turnOf = (gm: Page, name: string) =>
  gm.getByRole("complementary", { name: "Turno de" }).getByRole("heading", { name, exact: true });

/** Pasa turnos hasta que le toque a alguien. */
async function passUntil(gm: Page, name: string) {
  await expect(async () => {
    if (!(await turnOf(gm, name).isVisible()))
      await gm.getByRole("button", { name: "Siguiente turno" }).filter({ visible: true }).click();
    await expect(turnOf(gm, name)).toBeVisible({ timeout: 300 });
  }).toPass();
}

const byHand = async (gm: Page, name: string, hp: number) => {
  // Recién abierta la página, lo escrito antes de que responda se pierde: se repite hasta que esté en la lista
  await expect(async () => {
    await gm.getByLabel("Nombre", { exact: true }).fill(name);
    await gm.getByRole("textbox", { name: "Vida", exact: true }).fill(String(hp));
    await gm.getByRole("button", { name: "Sumar", exact: true }).click();
    await expect(gm.getByRole("button", { name: `Ocultar a ${name} a los jugadores` })).toBeVisible(
      { timeout: 2000 },
    );
  }).toPass();
};

test("el GM lleva la pelea y Ana juega desde su celular sin enterarse de lo oculto", async ({
  browser,
}, info) => {
  const client = await gmClient();
  const { worldId, lifeId } = await prepare(client);
  // Si una corrida anterior quedó por la mitad, su pelea se cierra
  const open = await client
    .from("live_combats")
    .select("id, version")
    .eq("playthrough_id", LOS_LOBOS)
    .neq("status", "closed");
  for (const one of open.data ?? [])
    await client.rpc("save_live_combat", {
      p_id: one.id,
      p_version: one.version,
      p_status: "closed",
      p_state: {},
      p_views: [],
    });

  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
  const phone = { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch };
  const ana = await (await browser.newContext(phone)).newPage();
  const leaks = watchLeaks(ana, MARKERS);
  await signIn(ana, "ana@wiki.local");
  await ana.goto("/w/eldoria");
  await ana.waitForLoadState("networkidle");
  await playAs(ana, "Lyra · Los Lobos");
  await ana.goto(URL);

  const gm = await person(browser, "gm@wiki.local");
  const gmSees = watchLeaks(gm, MARKERS.slice(1));
  await gm.setViewportSize({ width: 1440, height: 900 });
  await playLosLobos(gm);
  await gm.goto(URL);

  try {
    // Armar: Lyra ya está elegida; un enemigo a la vista y uno oculto
    await byHand(gm, "Bandido", HP);
    await byHand(gm, SECRET, 30);
    await gm.getByRole("button", { name: `Ocultar a ${SECRET} a los jugadores` }).click();
    await gm.getByRole("button", { name: /^Empezar la pelea/ }).click();
    await expect(gm.getByText("Ronda 1", { exact: true })).toBeVisible();

    // El turno de Ana le llega solo a su celular
    await passUntil(gm, "Lyra");
    await expect(ana.getByText("Te toca", { exact: true })).toBeVisible();
    const inFight = ana
      .getByRole("list", { name: "En la pelea" })
      .getByRole("listitem")
      .filter({ hasText: "Bandido" });
    await expect(inFight).toBeVisible();

    // Actúa el oculto: su celular sigue igual y su ataque queda en espera, sin decirle nada
    await gm.getByRole("button", { name: `Más opciones de ${SECRET}` }).click();
    await gm.getByRole("button", { name: "Darle el turno ahora" }).click();
    await expect(turnOf(gm, SECRET)).toBeVisible();
    await expect(ana.getByText("Te toca", { exact: true })).toBeVisible();

    // Ana ataca: con qué, a quién, los dados y mandar
    await ana.getByRole("button", { name: /^Cuerpo a cuerpo/ }).click();
    await expect(ana.getByText("¿A quién?")).toBeVisible();
    await ana.getByRole("button", { name: "Bandido", exact: true }).click();
    await ana.getByRole("button", { name: "Tirar los dados" }).click();
    await ana.getByLabel("Velocidad", { exact: true }).fill("20");
    await ana.getByLabel("Daño", { exact: true }).fill("7");
    await ana.getByRole("button", { name: "Mandar al GM" }).click();
    await expect(ana.getByText("Mandaste tu ataque")).toBeVisible();

    // Al GM le llega y nada cambió todavía. 20 de velocidad iguala la Reacción de 1d10: se puede defender
    await expect(gm.getByText("Lyra mandó un ataque")).toBeVisible();
    const row = gm.locator("li[data-row]").filter({ hasText: "Bandido" });
    await expect(row).toContainText(`${HP} / ${HP}`);
    await gm.getByRole("button", { name: "Resolverlo" }).click();
    await gm.getByRole("button", { name: "Esquivar" }).click();
    await gm.getByRole("button", { name: "Aplicar", exact: true }).click();
    await expect(row).toContainText(`${HP - 7} / ${HP}`);
    await expect(ana.getByText("Tu golpe le entró a Bandido.")).toBeVisible();

    // Deshacer devuelve la vida
    await gm.getByRole("button", { name: /^Deshacer/ }).click();
    await expect(row).toContainText(`${HP} / ${HP}`);

    // Atacan a Ana: elige cómo se defiende desde el celular y recién al aplicar cambia su ficha
    await gm.getByRole("button", { name: "Dejar el ataque (Esc)" }).click();
    await gm.getByRole("button", { name: "Más opciones de Bandido" }).click();
    await gm.getByRole("button", { name: "Darle el turno ahora" }).click();
    await expect(turnOf(gm, "Bandido")).toBeVisible();
    await gm
      .getByRole("complementary", { name: "Turno de" })
      .getByRole("button", { name: /^Cuerpo a cuerpo/ })
      .click();
    await gm.getByRole("button", { name: "Lyra", exact: true }).click();
    const speed = gm.getByLabel("Velocidad", { exact: true });
    await speed.fill("30"); // más que 1d20: seguro no llega a esquivar
    await speed.press("Enter");
    const damage = gm.getByLabel("Daño", { exact: true });
    await damage.fill("4");
    await damage.press("Enter");
    await gm.getByRole("checkbox", { name: "Crítico" }).uncheck();
    await expect(ana.getByText("Bandido te ataca")).toBeVisible();
    await ana.getByRole("button", { name: /^Esquivar/ }).click();
    await expect(gm.getByText(/No llega a esquivar/)).toBeVisible();
    expect(await life(client, lifeId)).toBe(10);
    await gm.getByRole("button", { name: "Aplicar", exact: true }).click();
    await expect(ana.getByText("Perdiste 4 de vida.")).toBeVisible();
    await expect.poll(() => life(client, lifeId)).toBe(6);

    // Ana se anota una pérdida; el GM la ve sola
    await ana.getByLabel("Cuánto cambia tu vida").fill("1");
    await ana.getByRole("button", { name: "Perdí" }).click();
    const lyra = gm.locator("li[data-row]").filter({ hasText: "Lyra" });
    await expect(lyra).toContainText("5 / 10");

    // Sangrado al Bandido, causado por Lyra: ella lo ve. Otro que no causó, no
    await passUntil(gm, "Lyra");
    await gm.getByRole("button", { name: /^Bandido/ }).click();
    await gm.getByRole("button", { name: "Estado", exact: true }).click();
    await expect(gm.getByLabel("Lo causó (ese jugador lo ve)")).toHaveValue(LYRA);
    await gm.getByRole("button", { name: /^Sangrado/ }).click();
    await expect(inFight).toContainText("Sangrado");
    await gm.getByRole("button", { name: /^Bandido/ }).click();
    await gm.getByRole("button", { name: "Estado", exact: true }).click();
    await gm.getByLabel("Lo causó (ese jugador lo ve)").selectOption("");
    await gm.getByRole("button", { name: /^Cegado/ }).click();
    await expect(row).toContainText("Cegado");

    // Al cerrar la ronda el sangrado se descuenta solo
    await expect(async () => {
      await gm.getByRole("button", { name: "Siguiente turno" }).filter({ visible: true }).click();
      await expect(gm.getByText("Ya descontado:")).toBeVisible({ timeout: 300 });
    }).toPass();
    await expect(row).toContainText(`${HP - 3} / ${HP}`);
    await passUntil(gm, "Lyra");
    await expect(ana.getByText("Te toca", { exact: true })).toBeVisible();
    await expect(inFight).not.toContainText("Cegado");

    // Recargar no pierde nada (una vez guardado: varios cambios seguidos se guardan de a uno)
    const saved = async () => {
      const { data } = await client
        .from("live_combats")
        .select("state")
        .eq("playthrough_id", LOS_LOBOS)
        .eq("status", "active")
        .single();
      const state = data?.state as { turn: string; people: { id: string; name: string }[] };
      return state?.people.find((one) => one.id === state.turn)?.name;
    };
    await expect.poll(saved).toBe("Lyra");
    await gm.reload();
    await expect(row).toContainText(`${HP - 3} / ${HP}`);
    await expect(gm.getByText("Sin guardar", { exact: false })).toHaveCount(0);

    // Hasta acá, a Ana no le llegó ni el oculto ni la vida del Bandido
    expect(await leaks()).toEqual([]);
    expect(await ana.content()).not.toContain(SECRET);
    // Control: con la misma búsqueda, al GM sí le aparece la vida
    expect((await gmSees()).length).toBeGreaterThan(0);

    // El GM decide mostrarla en palabras
    await gm.getByRole("button", { name: "Más opciones de Bandido" }).click();
    await gm.getByRole("button", { name: "Palabras", exact: true }).click();
    await gm.keyboard.press("Escape");
    await expect(inFight).toContainText("Con heridas");
    expect(await leaks()).toEqual([]);

    // Una nota: nace privada, y le llega a Ana cuando el GM la muestra
    await gm.getByLabel("Escribir una nota de este turno").fill("Cruje una rama");
    await gm.getByRole("button", { name: "Guardar nota" }).click();
    await gm.getByRole("button", { name: "Mostrar esta nota a los jugadores" }).click();
    await expect(ana.getByText("Cruje una rama")).toBeVisible();

    // Que la app juegue el turno: propone, y nada cambia si se descarta
    await passUntil(gm, "Bandido");
    await gm.getByRole("button", { name: "Que lo juegue la app" }).click();
    const proposed = gm.getByRole("region", { name: "Lo que haría" });
    await expect(proposed.getByRole("button", { name: "Aceptar y pasar el turno" })).toBeVisible();
    await gm.screenshot({ path: info.outputPath("turno-automatico.png") });
    await proposed.getByRole("button", { name: "Descartar" }).click();
    await gm.setViewportSize({ width: 1080, height: 810 });
    await gm.screenshot({ path: info.outputPath("tablet.png") });

    // La Vista de jugador tapa todo, y sigue puesta si se recarga
    await gm.getByRole("button", { name: "Vista de jugador", exact: true }).click();
    const shared = gm.getByRole("dialog", { name: "Vista de jugador" });
    for (const again of [false, true]) {
      if (again) await gm.reload();
      await expect(shared.getByText("Cruje una rama")).toBeVisible();
      await expect(shared.getByText("Lyra", { exact: true })).toBeVisible();
      expect(await shared.innerText()).not.toMatch(new RegExp(`${SECRET}|${HP}|87\\d\\d`));
      await expect(gm.getByRole("button", { name: "Siguiente turno" })).toHaveCount(0);
    }
    await gm.screenshot({ path: info.outputPath("vista-de-jugador.png") });
    await gm.getByRole("button", { name: "Salir de la vista de jugador" }).click();

    // Simular lo que falta y llevarlo a la partida
    await gm.getByRole("button", { name: "Simular", exact: true }).click();
    const sim = gm.getByRole("dialog", { name: "Simular la pelea" });
    await expect(sim.getByRole("status")).toBeVisible();
    await gm.screenshot({ path: info.outputPath("simular.png") });
    await sim.getByRole("button", { name: "Aplicar a la partida" }).click();
    await expect(sim).toHaveCount(0);
    await expect(gm.getByRole("button", { name: /^Deshacer: simulación/ })).toBeVisible();
    expect(await leaks()).toEqual([]);
    await gm.setViewportSize({ width: 1440, height: 900 });

    // Terminar, descansar y armar otra
    await gm.getByRole("button", { name: "Terminar la pelea" }).first().click();
    await expect(gm.getByRole("heading", { name: "Terminó la pelea" })).toBeVisible();
    await expect(ana.getByText("Terminó la pelea")).toBeVisible();
    await gm.getByRole("button", { name: "Descansar, todo el grupo" }).click();
    await expect(gm.getByText("El grupo descansó: vida y maná completos.")).toBeVisible();
    await expect.poll(() => life(client, lifeId)).toBe(10);
    await gm.getByRole("button", { name: "Armar otra pelea" }).click();
    await expect(gm.getByRole("heading", { name: "Enemigos" })).toBeVisible();
    await expect(ana.getByText("No hay ninguna pelea en curso")).toBeVisible();
    expect(await leaks()).toEqual([]);
  } finally {
    // La vida vuelve a la del seed: otros e2e (sheets) la esperan así
    await client.rpc("change_sheet_field", { p_field_id: lifeId, p_value: { current: 9 } });
    await setSystem(client, worldId, "none");
  }
  // Sin Rolleandou la pantalla no existe para nadie
  await ana.goto(URL);
  await expect(ana.getByText("No hay ninguna pelea en curso")).toHaveCount(0);
});
