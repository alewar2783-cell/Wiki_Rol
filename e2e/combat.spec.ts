import { expect, type Page, test } from "@playwright/test";
import { person } from "./helpers";

// El simulador de combate (parte 1) de punta a punta, con los usuarios del seed: el GM activa Rolleandou en Ajustes,
// arma una pelea (Lyra contra un enemigo rápido), la corre y la mira paso a paso; las fichas no cambian; Ana no lo ve.
// El resultado de la pelea es azaroso (semilla nueva cada vez), así que nada depende de quién gane: el enemigo no tiene
// dados, no puede atacar, y la pelea termina siempre con un «Gana …» (o, si huyó o se rindió, también queda un ganador).
test.setTimeout(120_000);

const sideOf = (page: Page, index: number) =>
  page
    .locator("section")
    .filter({ has: page.locator('input[aria-label="Nombre del bando"]') })
    .nth(index);

/** La Vida que muestra la ficha de Lyra (la abre el GM desde el panel del mundo). */
async function lyraLife(gm: Page): Promise<string> {
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  const row = gm
    .getByRole("listitem")
    .filter({ hasText: "Lyra" })
    .filter({ has: gm.getByRole("link", { name: "Ficha", exact: true }) })
    .first();
  await row.getByRole("link", { name: "Ficha", exact: true }).click();
  await gm.waitForURL("**/fichas/**");
  await expect(gm.locator('[data-live-sheet="on"]')).toBeAttached({ timeout: 15_000 });
  const life = gm
    .getByRole("region", { name: "Recursos" })
    .getByRole("textbox", { name: "Vida", exact: true });
  await expect(life).toBeVisible();
  return life.inputValue();
}

/** Cuántas entradas tiene el Registro de tiradas (se abre desde la barra superior). */
async function rollLogEntries(page: Page): Promise<number> {
  const log = page.getByRole("region", { name: "Registro de la partida" });
  if (!(await log.isVisible()))
    await page.getByRole("button", { name: "Registro de tiradas" }).click();
  await expect(log).toBeVisible();
  await page.waitForTimeout(1000); // (que termine de cargar las entradas)
  return log.getByRole("listitem").count();
}

test("el GM activa Rolleandou, arma y corre una pelea sin tocar las fichas, y Ana no ve el simulador", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");

  // 1. Ajustes → Combate → Rolleandou → Guardar
  await gm.goto("/w/eldoria/ajustes");
  await gm.waitForLoadState("networkidle");
  const system = gm.getByLabel("Sistema de combate", { exact: true });
  await system.selectOption("rolleandou");
  // (el bloque de Combate es el que contiene el selector de sistema; la página tiene otros «Guardar»)
  const settings = gm
    .locator("div")
    .filter({ has: system })
    .filter({ has: gm.getByLabel("Velocidad", { exact: true }) })
    .last();
  await settings.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(settings.getByText("Guardado", { exact: true })).toBeVisible();

  // …y en el menú aparece «Simulador»
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  const menu = gm.getByRole("link", { name: "Simulador", exact: true }).filter({ visible: true });
  await expect(menu.first()).toBeVisible();

  // Lo que tienen las fichas antes de pelear
  const lifeBefore = await lyraLife(gm);
  const entriesBefore = await rollLogEntries(gm);

  // 2. Armar: Lyra en el bando 1, un «Bandido» (enemigo rápido) en el bando 2
  await gm.goto("/w/eldoria/simulador");
  await gm.waitForLoadState("networkidle");
  await expect(gm.getByRole("heading", { name: "Simulador de combate", level: 1 })).toBeVisible();
  const one = sideOf(gm, 0);
  await one.locator("select").selectOption({ label: "Lyra" });
  await one.getByRole("button", { name: "Agregar", exact: true }).click();
  await expect(one.getByRole("button", { name: "Editar a Lyra" })).toBeVisible();

  // Su ficha D&D no tiene V: se la cargamos para esta simulación («Editar» no toca la ficha)
  await one.getByRole("button", { name: "Editar a Lyra" }).click();
  const editor = gm.getByRole("dialog", { name: "Editar a Lyra" });
  await editor.getByLabel("V", { exact: true }).fill("1d20");
  await editor.getByLabel("DMG", { exact: true }).fill("1d8");
  const melee = editor.getByRole("checkbox", { name: "Cuerpo a cuerpo" });
  await expect(melee).toBeEnabled();
  if (!(await melee.isChecked())) await melee.check();
  await editor.getByRole("button", { name: "Cerrar" }).click();
  await expect(editor).toHaveCount(0);

  const two = sideOf(gm, 1);
  const quick = two.getByRole("group", { name: "Enemigo rápido" });
  await quick.getByLabel("Nombre", { exact: true }).fill("Bandido");
  await quick.getByLabel("HP", { exact: true }).fill("60");
  await quick.getByRole("button", { name: "Agregar enemigo" }).click();
  await expect(two.getByRole("button", { name: "Editar a Bandido" })).toBeVisible();

  // 3. Pelea única: hay ganador y el registro tiene la ronda 1
  await gm.getByRole("button", { name: "Pelea única" }).click();
  await expect(gm.getByRole("heading", { name: "Resultado" })).toBeVisible();
  await expect(gm.getByText(/^Gana .* en la ronda \d+\.$/)).toBeVisible();
  await expect(gm.getByText(/^Semilla \d+$/)).toBeVisible();
  await expect(gm.getByRole("heading", { name: "Ronda 1", exact: true })).toBeVisible();

  // 4. Las fichas no cambian: la misma vida y ninguna tirada nueva en el registro
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  expect(await lyraLife(gm)).toBe(lifeBefore);
  expect(await rollLogEntries(gm)).toBe(entriesBefore);

  // 5. Paso a paso: cada «Siguiente» suma líneas al registro
  await gm.goto("/w/eldoria/simulador");
  await gm.waitForLoadState("networkidle");
  await one.locator("select").selectOption({ label: "Lyra" });
  await one.getByRole("button", { name: "Agregar", exact: true }).click();
  await one.getByRole("button", { name: "Editar a Lyra" }).click();
  const editor2 = gm.getByRole("dialog", { name: "Editar a Lyra" });
  await editor2.getByLabel("V", { exact: true }).fill("1d20");
  await editor2.getByLabel("DMG", { exact: true }).fill("1d8");
  const melee2 = editor2.getByRole("checkbox", { name: "Cuerpo a cuerpo" });
  if (!(await melee2.isChecked())) await melee2.check();
  await editor2.getByRole("button", { name: "Cerrar" }).click();
  const quick2 = sideOf(gm, 1).getByRole("group", { name: "Enemigo rápido" });
  await quick2.getByLabel("Nombre", { exact: true }).fill("Bandido");
  await quick2.getByLabel("HP", { exact: true }).fill("60");
  await quick2.getByRole("button", { name: "Agregar enemigo" }).click();
  await gm.getByRole("button", { name: "Paso a paso" }).click();
  await expect(gm.getByText("La pelea todavía no empezó.")).toHaveCount(0);

  const lines = gm.getByRole("region", { name: "Registro", exact: true }).getByRole("listitem");
  const start = await lines.count();
  const next = gm.getByRole("button", { name: "Siguiente", exact: true });
  await next.click();
  await expect.poll(() => lines.count()).toBeGreaterThan(start);
  const afterOne = await lines.count();
  // (con 60 de vida el Bandido no cae en el primer turno; si la pelea ya terminó, no hay segundo paso)
  if (await next.isEnabled()) {
    await next.click();
    await expect.poll(() => lines.count()).toBeGreaterThan(afterOne);
  }
  await gm.getByRole("button", { name: "Hasta el final" }).click();
  await expect(gm.getByText(/^Gana .* en la ronda \d+\.$/)).toBeVisible();

  // 6. Ana (jugadora): 404 y sin «Simulador» en el menú
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria/simulador");
  // (la pantalla se transmite con 200 aunque sea un 404: se comprueba lo que se ve)
  await expect(ana.getByText("Página no encontrada")).toBeVisible();
  await expect(ana.getByRole("heading", { name: "Simulador de combate" })).toHaveCount(0);
  await ana.goto("/w/eldoria");
  await ana.waitForLoadState("networkidle");
  await expect(ana.getByRole("link", { name: "Simulador", exact: true })).toHaveCount(0);
});
