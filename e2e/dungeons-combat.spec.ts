import { expect, type Page, test } from "@playwright/test";
import { person, playLosLobos, watchLeaks } from "./helpers";

// De la mazmorra al combate: el GM elige la criatura de un pin, empieza la pelea desde la sala y, al terminar, el pin queda
// resuelto. La jugadora no recibe nada mientras los enemigos estén ocultos.
test.setTimeout(240_000);
test.use({ actionTimeout: 15_000 });

const COLS = 20;
const NAME = `Cueva CANARIO-combate ${Date.now().toString(36)}`;

async function setSystem(gm: Page, value: "none" | "rolleandou") {
  await gm.goto("/w/eldoria/ajustes?s=reglas");
  await gm.waitForLoadState("networkidle");
  const system = gm.getByLabel("Sistema de combate", { exact: true });
  await system.selectOption(value);
  const settings = gm
    .locator("div")
    .filter({ has: system })
    .filter({ has: gm.getByRole("button", { name: "Guardar", exact: true }) })
    .last();
  await settings.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(settings.getByText("Guardado", { exact: true })).toBeVisible();
}

async function planPoint(page: Page, col: number, row: number) {
  const svg = page.locator("[data-dungeon-canvas] > svg");
  await svg.scrollIntoViewIfNeeded();
  const box = (await svg.boundingBox())!;
  const cell = box.width / COLS;
  return { x: box.x + (col + 0.5) * cell, y: box.y + (row + 0.5) * cell };
}

test("una sala de la mazmorra se pelea y sus enemigos quedan resueltos", async ({ browser }) => {
  const gm = await person(browser, "gm@wiki.local");
  await gm.setViewportSize({ width: 1440, height: 900 });
  await setSystem(gm, "rolleandou");
  try {
    await gm.goto("/w/eldoria/bestiario");
    const base = gm.getByRole("button", { name: "Empezar con la base" });
    const wolf = gm.getByRole("button", { name: /^Lobo/ }).first();
    await expect(base.or(wolf).first()).toBeVisible();
    if (await base.isVisible()) await base.click();
    await expect(wolf).toBeVisible();
    await playLosLobos(gm);

    // Una mazmorra con una sala y dos enemigos
    await gm.goto("/w/eldoria/mazmorras");
    await gm.waitForLoadState("networkidle");
    await gm.getByRole("button", { name: "Nueva mazmorra", exact: true }).click();
    const create = gm.getByRole("form", { name: "Nueva mazmorra" });
    await create.getByLabel("Nombre", { exact: true }).fill(NAME);
    await create.getByRole("button", { name: "Crear mazmorra" }).click();
    await gm.waitForURL(/\/mazmorras\/[0-9a-f-]{36}$/);
    const url = gm.url();
    await gm.locator("[data-edit-toggle]").click();
    await gm.locator('[data-tool="room"]').click();
    const from = await planPoint(gm, 2, 2);
    const to = await planPoint(gm, 6, 6);
    await gm.mouse.move(from.x, from.y);
    await gm.mouse.down();
    await gm.mouse.move(to.x, to.y, { steps: 5 });
    await gm.mouse.up();
    await expect(gm.locator("[data-room-id]")).toHaveCount(1);
    await gm.locator('[data-tool="pin"]').click();
    const spot = await planPoint(gm, 4, 4);
    await gm.mouse.click(spot.x, spot.y);
    const form = gm.locator("[data-pin-form]");
    await form.getByLabel("Buscar criatura").fill("lobo gigante");
    await form.getByLabel("Buscar criatura").press("Enter");
    await expect(form.locator("[data-pin-beast-name]")).toHaveText(/^Lobo gigante · vida \d+$/);
    // La etiqueta la escribe el GM: es lo que vería un jugador
    await expect(form.locator("[data-pin-label]")).toHaveValue("");
    await form.locator("[data-pin-quantity]").fill("2");
    await form.locator("[data-pin-save]").click();
    await expect(form).toHaveCount(0);
    await gm.locator("[data-edit-toggle]").click();

    // A pelear: entran ocultos, porque los jugadores no ven ese pin
    const ana = await person(browser, "ana@wiki.local");
    const leaks = watchLeaks(ana, ["CANARIO-combate", "Lobo gigante"]);
    await gm.goto(url);
    await gm.locator("[data-room-id]").click({ position: { x: 4, y: 4 } });
    await gm.getByRole("link", { name: "Empezar combate (2 enemigos)" }).click();
    await gm.waitForURL(/\/combate\?sala=/);
    await expect(gm.getByText(`Enemigos de «Sala».`)).toBeVisible();
    // Solo lo que está a la vista: Next conserva escondida la mazmorra, que también dice «oculto»
    await expect(gm.getByText(/oculto$/).filter({ visible: true })).toHaveCount(1);
    await gm.getByRole("button", { name: /^Empezar la pelea/ }).click();
    await expect(gm.getByText("Ronda 1", { exact: true })).toBeVisible();
    const wolves = gm.locator("li[data-row]").filter({ hasText: "Lobo gigante" });
    await expect(wolves).toHaveCount(2);
    await ana.goto("/w/eldoria/combate");
    await ana.waitForLoadState("networkidle");
    expect(await leaks()).toEqual([]);
    await ana.context().close();

    // Huyen los dos: al cerrar, el pin queda resuelto y se vuelve a la misma sala
    for (const letter of ["A", "B"]) {
      await gm.getByRole("button", { name: `Más opciones de Lobo gigante ${letter}` }).click();
      await gm.getByRole("button", { name: "Huyó", exact: true }).click();
    }
    await gm.getByRole("button", { name: "Terminar la pelea" }).first().click();
    await gm.getByRole("button", { name: "Volver a la mazmorra" }).click();
    await gm.waitForURL(/\/mazmorras\/.*sala=/);
    await expect(gm.getByText("Los enemigos de esta sala ya están resueltos.")).toBeVisible();

    await gm.goto(url);
    await gm.locator("[data-edit-toggle]").click();
    await gm.locator("summary", { hasText: "Ajustes de la mazmorra" }).click();
    await gm.getByLabel("Nombre de la mazmorra para confirmar").fill(NAME);
    await gm.locator('[data-dungeon-action="delete"]').click();
    await gm.waitForURL(/\/mazmorras$/);
  } finally {
    await setSystem(gm, "none");
    await gm.context().close();
  }
});
