import { expect, type Page, test } from "@playwright/test";
import { openDice, openNow, openSection, openSheet, person, playLosLobos } from "./helpers";

// El simulador de combate (parte 1) de punta a punta, con los usuarios del seed: el GM activa Rolleandou en Ajustes,
// arma una pelea (Lyra contra un enemigo rápido), la corre y la mira paso a paso; las fichas no cambian; Ana no lo ve.
// El resultado de la pelea es azaroso (semilla nueva cada vez), así que nada depende de quién gane: el enemigo no tiene
// dados, no puede atacar, y es Berserker (ni huye ni se rinde), así que Lyra ataca de verdad y la pelea termina con un
// «Gana …». Al final el mundo vuelve a «Ninguno» para dejar la base compartida como estaba.
test.setTimeout(120_000);

async function setSystem(gm: Page, value: "none" | "rolleandou") {
  await gm.goto("/w/eldoria/ajustes?s=reglas");
  await gm.waitForLoadState("networkidle");
  const system = gm.getByLabel("Sistema de combate", { exact: true });
  await system.selectOption(value);
  // (el bloque de Combate es el más chico que tiene el selector de sistema y un «Guardar»; la página tiene otros)
  const settings = gm
    .locator("div")
    .filter({ has: system })
    .filter({ has: gm.getByRole("button", { name: "Guardar", exact: true }) })
    .last();
  await settings.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(settings.getByText("Guardado", { exact: true })).toBeVisible();
}

/** Arma la pelea: Lyra (V 1d20, DMG 1d8) contra un «Bandido» Berserker de 60 HP sin dados. */
async function buildFight(gm: Page) {
  await gm.goto("/w/eldoria/simulador");
  await gm.waitForLoadState("networkidle");
  await expect(gm.getByRole("heading", { name: "Combate", level: 1 })).toBeVisible();
  const one = sideOf(gm, 0);
  await one.locator("select").selectOption({ label: "Lyra" });
  await one.getByRole("button", { name: "Agregar", exact: true }).click();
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
  await quick.locator("summary").click();
  await quick.getByLabel("Nombre", { exact: true }).fill("Bandido");
  await quick.getByLabel("HP", { exact: true }).fill("60");
  await quick.getByRole("button", { name: "Agregar enemigo" }).click();
  // Berserker: no huye ni se rinde, así que la pelea no termina sin que Lyra pegue
  await two.getByRole("button", { name: "Editar a Bandido" }).click();
  const bandit = gm.getByRole("dialog", { name: "Editar a Bandido" });
  await bandit.getByLabel("Personalidad").selectOption({ label: "Berserker" });
  await expect(bandit.getByRole("checkbox", { name: "Puede rendirse" })).toBeDisabled();
  await bandit.getByRole("button", { name: "Cerrar" }).click();
  await expect(bandit).toHaveCount(0);
}

const sideOf = (page: Page, index: number) =>
  page
    .locator('input[aria-label="Nombre del bando"]')
    .nth(index)
    .locator("xpath=ancestor::section[1]");

/** La Vida (y el Maná) que muestra la ficha de Lyra (la abre el GM desde «Personajes»). */
async function lyraLife(gm: Page): Promise<string> {
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  await openSheet(gm, "Lyra");
  await gm.waitForURL("**/fichas/**");
  await expect(gm.locator('[data-live-sheet="on"]')).toBeAttached({ timeout: 15_000 });
  // (los recursos viven en «Ahora en juego»)
  await openNow(gm);
  const life = gm
    .getByRole("region", { name: "Recursos" })
    .getByRole("textbox", { name: "Vida", exact: true });
  await expect(life).toBeVisible();
  // (el Maná va junto con la Vida si la ficha lo tiene)
  const mana = gm
    .getByRole("region", { name: "Recursos" })
    .getByRole("textbox", { name: "Maná", exact: true });
  const manaText = (await mana.count()) > 0 ? await mana.inputValue() : "sin maná";
  return `${await life.inputValue()} | ${manaText}`;
}

/**
 * Lo que muestra el Registro de tiradas (se abre desde la barra superior): el texto de todas sus entradas, una vez que
 * deja de cambiar. (El conteo solo no alcanza: con el registro lleno, una tirada nueva no cambia cuántas hay.)
 */
async function rollLogTexts(page: Page): Promise<string[]> {
  const log = page.getByRole("region", { name: "Registro de la partida" });
  if (!(await log.isVisible())) await openDice(page);
  await expect(log).toBeVisible();
  const read = () => log.getByRole("listitem").allInnerTexts();
  let last: string[] | null = null;
  await expect
    .poll(
      async () => {
        const now = await read();
        const same = last !== null && now.join("|") === last.join("|");
        last = now;
        return same;
      },
      { intervals: [500], timeout: 15_000 },
    )
    .toBe(true);
  return last ?? [];
}

test("el GM activa Rolleandou, arma y corre una pelea sin tocar las fichas, y Ana no ve el simulador", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");

  // 1. Ajustes → Combate → Rolleandou → Guardar
  await setSystem(gm, "rolleandou");

  // …y en el menú aparece «Combate», con el Simulador adentro
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  await openSection(gm, "Herramientas");
  const menu = gm.getByRole("link", { name: "Combate", exact: true }).filter({ visible: true });
  await expect(menu.first()).toBeVisible();
  await gm.goto("/w/eldoria/combate");
  await expect(gm.getByRole("link", { name: "Simulador", exact: true })).toBeVisible();

  // Lo que tienen las fichas antes de pelear (el GM juega en «Los Lobos»: su registro de tiradas trae las del seed)
  await playLosLobos(gm);
  const lifeBefore = await lyraLife(gm);
  const logBefore = await rollLogTexts(gm);
  expect(logBefore.length).toBeGreaterThan(0);

  // 2. Armar: Lyra en el bando 1, un «Bandido» (enemigo rápido) en el bando 2
  await buildFight(gm);

  // 3. Pelea única: hay ganador y el registro tiene la ronda 1
  await gm.getByRole("button", { name: "Pelea única" }).click();
  await expect(gm.getByRole("heading", { name: "Resultado" })).toBeVisible();
  await expect(gm.getByText(/^Gana .* en la ronda \d+\.$/)).toBeVisible();
  await expect(gm.getByText(/^Semilla \d+$/)).toBeVisible();
  await expect(gm.getByRole("heading", { name: "Ronda 1", exact: true })).toBeVisible();
  // Lyra ataca de verdad (el Bandido no puede huir ni rendirse)
  await expect(gm.getByText(/^Lyra ataca a Bandido cuerpo a cuerpo/).first()).toBeVisible();

  // 4. Las fichas no cambian: la misma vida y ninguna tirada nueva en el registro
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  expect(await lyraLife(gm)).toBe(lifeBefore);
  expect(await rollLogTexts(gm)).toEqual(logBefore);

  // 5. Paso a paso: cada «Siguiente» suma líneas al registro
  await buildFight(gm);
  await gm.getByRole("button", { name: "Paso a paso" }).click();
  await expect(gm.getByText("La pelea todavía no empezó.")).toHaveCount(0);

  const lines = gm.getByRole("region", { name: "Registro", exact: true }).getByRole("listitem");
  const start = await lines.count();
  const next = gm.getByRole("button", { name: "Siguiente", exact: true });
  await next.click();
  await expect.poll(() => lines.count()).toBeGreaterThan(start);
  const afterOne = await lines.count();
  // (con 60 de vida el Bandido no cae en dos turnos: 1d8 por golpe)
  await expect(next).toBeEnabled();
  await next.click();
  await expect.poll(() => lines.count()).toBeGreaterThan(afterOne);
  await gm.getByRole("button", { name: "Hasta el final" }).click();
  await expect(gm.getByText(/^Gana .* en la ronda \d+\.$/)).toBeVisible();

  // 6. Ana (jugadora): 404 y sin «Simulador» en el menú
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria/simulador");
  // (la pantalla se transmite con 200 aunque sea un 404: se comprueba lo que se ve)
  await expect(ana.getByText("Página no encontrada")).toBeVisible();
  await expect(ana.getByRole("heading", { name: "Combate", exact: true })).toHaveCount(0);
  await ana.goto("/w/eldoria");
  await ana.waitForLoadState("networkidle");
  await expect(ana.getByRole("link", { name: "Simulador", exact: true })).toHaveCount(0);
});

// Habilidades (parte 2a). El enemigo no tiene dados: no puede atacar ni interrumpir, así que a Lyra le conviene
// siempre concentrarse para el «Disparo certero» (el motor lo decide igual en 150 de 150 semillas probadas). Por eso
// el registro siempre trae «se concentra para «Disparo certero»», sin depender de quién gane ni de los dados.
// Las habilidades de ejemplo quedan en el catálogo local a propósito (el botón es idempotente: no las duplica).
test("el GM suma habilidades de ejemplo a Lyra en el simulador, la pelea las usa y las fichas no cambian; Ana no ve el botón", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  await setSystem(gm, "rolleandou");

  // 1. Catálogo → Habilidades → ejemplos (el botón es idempotente: puede no agregar ninguna si ya estaban)
  await gm.goto("/w/eldoria/catalogo?tab=habilidades");
  await gm.waitForLoadState("networkidle");
  await gm.getByRole("button", { name: "Agregar habilidades de ejemplo", exact: true }).click();
  await expect(gm.getByText(/^(Se agregaron? \d+|Ya estaban todas las de ejemplo)\.$/)).toBeVisible(
    {
      timeout: 15_000,
    },
  );
  await expect(gm.getByText("Batido de velocidad").first()).toBeVisible();
  await expect(gm.getByText("Disparo certero").first()).toBeVisible();

  // …y Ana (jugadora) no tiene ese botón
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria/catalogo?tab=habilidades");
  await ana.waitForLoadState("networkidle");
  // (primero se comprueba que la página cargó, para que «no hay botón» pruebe algo)
  await expect(ana.getByRole("link", { name: "Habilidades", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(ana.getByRole("button", { name: "Agregar habilidades de ejemplo" })).toHaveCount(0);

  // 2. Lo que tienen las fichas antes de pelear
  await playLosLobos(gm);
  const lifeBefore = await lyraLife(gm);
  const logBefore = await rollLogTexts(gm);
  expect(logBefore.length).toBeGreaterThan(0);

  // 3. Armar: Lyra con maná 30, a distancia y con las dos habilidades, contra un Bandido sin dados
  await gm.goto("/w/eldoria/simulador");
  await gm.waitForLoadState("networkidle");
  const one = sideOf(gm, 0);
  await one.locator("select").selectOption({ label: "Lyra" });
  await one.getByRole("button", { name: "Agregar", exact: true }).click();
  await one.getByRole("button", { name: "Editar a Lyra" }).click();
  const editor = gm.getByRole("dialog", { name: "Editar a Lyra" });
  await editor.getByLabel("V", { exact: true }).fill("1d20");
  await editor.getByLabel("DMG", { exact: true }).fill("1d8");
  await editor.getByLabel("Precisión", { exact: true }).fill("1d20");
  await editor.getByLabel("DMG a distancia", { exact: true }).fill("1d10");
  await editor.getByLabel("Maná máximo", { exact: true }).fill("30");
  await editor.getByLabel("Maná actual", { exact: true }).fill("30");
  const ranged = editor.getByRole("checkbox", { name: "A distancia" });
  await expect(ranged).toBeEnabled();
  if (!(await ranged.isChecked())) await ranged.check();

  // Las dos de ejemplo se suman desde el catálogo (la ficha no cambia)
  for (const name of ["Batido de velocidad", "Disparo certero"]) {
    await editor
      .getByRole("combobox", { name: /Sumar del catálogo/ })
      .selectOption({ label: name });
    await editor.getByRole("button", { name: "Sumar", exact: true }).click();
    await expect(editor.getByLabel(`Usar ${name}`, { exact: true })).toBeChecked();
  }
  await expect(editor.getByLabel("Maná de Batido de velocidad", { exact: true })).toHaveValue("15");
  await expect(editor.getByLabel("Maná de Disparo certero", { exact: true })).toHaveValue("0");
  await editor.getByRole("button", { name: "Cerrar" }).click();
  await expect(editor).toHaveCount(0);

  const two = sideOf(gm, 1);
  const quick = two.getByRole("group", { name: "Enemigo rápido" });
  await quick.locator("summary").click();
  await quick.getByLabel("Nombre", { exact: true }).fill("Bandido");
  await quick.getByLabel("HP", { exact: true }).fill("60");
  await quick.getByRole("button", { name: "Agregar enemigo" }).click();
  await two.getByRole("button", { name: "Editar a Bandido" }).click();
  const bandit = gm.getByRole("dialog", { name: "Editar a Bandido" });
  await bandit.getByLabel("Personalidad").selectOption({ label: "Berserker" });
  await bandit.getByRole("button", { name: "Cerrar" }).click();
  await expect(bandit).toHaveCount(0);

  // 4. Pelea única: termina y el registro muestra la concentración para el Disparo certero
  await gm.getByRole("button", { name: "Pelea única" }).click();
  await expect(gm.getByRole("heading", { name: "Resultado" })).toBeVisible();
  await expect(gm.getByText(/^Gana .* en la ronda \d+\.$/)).toBeVisible();
  await expect(gm.getByText(/Lyra se concentra para «Disparo certero»/).first()).toBeVisible();

  // 5. Las fichas no cambian: vida, maná y Registro de tiradas de Lyra
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  expect(await lyraLife(gm)).toBe(lifeBefore);
  expect(await rollLogTexts(gm)).toEqual(logBefore);
});

// La base de CI se comparte entre specs: el mundo vuelve a «Ninguno» pase lo que pase
test.afterAll(async ({ browser }) => {
  const gm = await person(browser, "gm@wiki.local");
  await setSystem(gm, "none");
  await gm.context().close();
});

test("una ficha sin sus dados de combate igual se simula, con lo que falta en 0", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  await setSystem(gm, "rolleandou");
  await gm.goto("/w/eldoria/simulador");
  await gm.waitForLoadState("networkidle");
  // La ficha D&D de Lyra no tiene los dados de Rolleandou: entra con 0 y un aviso, y nada se traba
  for (const index of [0, 1]) {
    const side = sideOf(gm, index);
    await side.locator("select").selectOption({ label: "Lyra" });
    await side.getByRole("button", { name: "Agregar", exact: true }).click();
    await expect(side.getByText(/^En 0 en la ficha: /)).toBeVisible();
    await expect(side.getByText(/no puede lastimar a nadie/)).toBeVisible();
  }
  const start = gm.getByRole("button", { name: "Pelea única" });
  await expect(start).toBeEnabled();
  await start.click();
  await expect(gm.getByText(/La pelea termina/).first()).toBeVisible({ timeout: 20_000 });
  await setSystem(gm, "none");
});
