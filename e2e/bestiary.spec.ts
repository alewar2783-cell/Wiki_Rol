import { expect, type Page, test } from "@playwright/test";
import { openContext, openNow, person, playLosLobos, watchLeaks } from "./helpers";

// Bestiario por piezas: el circuito del GM (base de fábrica, armar, crear, guardar, recargar, probar en el Simulador) y que
// a una jugadora no le llegue ni rastro. Lo que se crea lleva una marca inventada para poder buscarla en las respuestas.
test.setTimeout(240_000);
test.use({ actionTimeout: 15_000 });
test.describe.configure({ mode: "serial" });

const URL = "/w/eldoria/bestiario";
const MARK = "Zarrapastroso";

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

test("el GM arma, crea, guarda y prueba una criatura", async ({ browser }) => {
  const gm = await person(browser, "gm@wiki.local");
  await setSystem(gm, "rolleandou");
  try {
    await gm.goto(URL);
    await gm.getByRole("button", { name: "Empezar con la base" }).click();
    await expect(gm.getByRole("button", { name: /^Esqueleto/ })).toBeVisible();

    // Escrita entera, con Enter
    const search = gm.getByRole("combobox", { name: "Buscar una pieza o escribir" });
    await search.fill("esqueleto gigante armadura de oro");
    await search.press("Enter");
    const result = gm.getByRole("complementary", { name: "Resultado" });
    const name = result.getByLabel("Nombre (se puede cambiar)");
    await expect(name).toHaveValue("Esqueleto gigante con armadura de oro");
    await expect(gm.getByRole("button", { name: "Gigante", pressed: true })).toBeVisible();

    // Una especie propia: queda elegida y conserva lo puesto
    await gm.getByRole("button", { name: "Crear", exact: true }).click();
    await gm.getByRole("button", { name: "Especie", exact: true }).click();
    let form = gm.getByRole("dialog", { name: "Crear especie" });
    await form.getByLabel("Nombre", { exact: true }).fill(MARK);
    await form.getByRole("button", { name: "Fuerte", exact: true }).click();
    await form.getByRole("button", { name: "Crear y usar" }).click();
    await expect(form).toBeHidden();
    await expect(name).toHaveValue(`${MARK} gigante con armadura de oro`);

    // Un modificador propio: queda puesto
    await gm.getByRole("button", { name: "Crear un modificador de rasgos" }).click();
    form = gm.getByRole("dialog", { name: "Crear modificador" });
    await form.getByLabel("Nombre", { exact: true }).fill("De cristal");
    await form.getByRole("button", { name: "Crear y usar" }).click();
    await expect(form).toBeHidden();
    await expect(name).toHaveValue(`${MARK} gigante de cristal con armadura de oro`);

    await result.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(result.getByRole("button", { name: "Guardar cambios" })).toBeVisible();

    // Recargar no pierde nada: ni lo que se arma ni lo guardado
    await gm.reload();
    await expect(name).toHaveValue(`${MARK} gigante de cristal con armadura de oro`);
    await gm.getByRole("button", { name: "Mis combinaciones" }).click();
    await gm.getByRole("button", { name: new RegExp(`^${MARK} gigante de cristal`) }).click();

    // Peleas de verdad, en un worker
    await result.getByRole("button", { name: "Probar 10 peleas" }).click();
    await expect(result.getByText(/el grupo (gana|ganó) \d+ de/i)).toBeVisible({ timeout: 20_000 });

    // Al Simulador, dos copias
    await result.getByRole("button", { name: "Uno más" }).click();
    await result.getByRole("button", { name: "Probar en el Simulador" }).click();
    await gm.getByRole("button", { name: "Abrir el Simulador" }).click();
    await gm.waitForURL("**/simulador");
    await expect(gm.getByText("Entraron 2 criaturas del bestiario.")).toBeVisible();
    await expect(
      gm
        .getByText(new RegExp(`${MARK}.* 2$`))
        .filter({ visible: true })
        .first(),
    ).toBeVisible();

    // A la partida: dos mini-fichas con su vida, que quedan para el GM
    await gm.goto(URL);
    await gm.getByRole("button", { name: "Mis combinaciones" }).click();
    await gm.getByRole("button", { name: new RegExp(`^${MARK} gigante de cristal`) }).click();
    await result.getByRole("button", { name: "Uno más" }).click();
    await result.getByRole("button", { name: "Poner en la partida" }).click();
    const place = gm.getByRole("dialog", { name: "Poner en la partida" });
    await expect(place.getByRole("listitem")).toHaveCount(2);
    const where = place.getByRole("combobox");
    const lobos = where.locator("option", { hasText: "Los Lobos" });
    await where.selectOption((await lobos.getAttribute("value"))!);
    await place.getByRole("button", { name: "Poner en la partida" }).click();
    await expect(gm.getByText(/^Entraron 2 criaturas en .*Los Lobos\.$/)).toBeVisible();
    await gm.getByRole("button", { name: "Ver las fichas" }).click();
    await gm.waitForURL("**/fichas");
    await gm
      .getByRole("link", { name: new RegExp(`${MARK}.* 1$`) })
      .first()
      .click();
    await openNow(gm);
    await expect(gm.getByRole("progressbar", { name: "Vida" }).first()).toBeVisible();

    // Y entra al combate en vivo con los dados de su ficha: ataca a Lyra con números de verdad
    // (en pantalla grande el panel del turno queda siempre abierto)
    await gm.setViewportSize({ width: 1440, height: 900 });
    await playLosLobos(gm);
    await gm.goto("/w/eldoria/combate");
    await gm.getByLabel("Buscar enemigos").fill(MARK);
    await gm.getByRole("button", { name: new RegExp(`${MARK}.* 1\\s*Mini-ficha`) }).click();
    // Oculta: así tampoco llega a los jugadores de las pruebas que siguen
    await gm.getByRole("button", { name: new RegExp(`^Ocultar a ${MARK}`) }).click();
    await gm.getByRole("button", { name: /^Empezar la pelea/ }).click();
    await expect(gm.getByText("Ronda 1", { exact: true })).toBeVisible();
    await expect(gm.locator("li[data-row]").filter({ hasText: MARK })).toHaveCount(1);
    const turn = gm.getByRole("complementary", { name: "Turno de" });
    const itsTurn = turn.getByRole("heading", { name: new RegExp(`^${MARK}`) });
    await expect(turn.getByRole("heading").first()).toBeVisible();
    // El orden sale por azar: si ya le tocó primero, no hay turno que darle
    if (!(await itsTurn.isVisible())) {
      await gm.getByRole("button", { name: new RegExp(`^Más opciones de ${MARK}`) }).click();
      await gm.getByRole("button", { name: "Darle el turno ahora" }).click();
    }
    await expect(itsTurn).toBeVisible();
    await turn.getByRole("button", { name: /^Cuerpo a cuerpo/ }).click();
    await gm.getByRole("button", { name: "Lyra", exact: true }).click();
    await expect(gm.getByLabel("Velocidad", { exact: true })).toHaveValue(/^[1-9]\d*$/);
    await expect(gm.getByLabel("Daño", { exact: true })).toHaveValue(/^[1-9]\d*$/);
    await gm.getByRole("button", { name: "Dejar el ataque (Esc)" }).click();
    await gm.getByRole("button", { name: "Terminar la pelea" }).click();
    await gm.getByRole("button", { name: "Armar otra pelea" }).click();
    await expect(gm.getByRole("heading", { name: "Enemigos" })).toBeVisible();
    // Que el cierre termine de guardarse: irse antes dejaba la pelea abierta para las pruebas que siguen
    await gm.waitForTimeout(1_500);
  } finally {
    await setSystem(gm, "none");
    await gm.context().close();
  }
});

test("una jugadora no ve ni rastro del bestiario", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  const leaks = watchLeaks(ana, [MARK, "bestiary_", "CANARIO-"]);
  await ana.goto("/w/eldoria");
  await ana.waitForLoadState("networkidle");
  await expect(ana.getByRole("link", { name: /Bestiario/ })).toHaveCount(0);
  await expect(ana.getByRole("button", { name: /Bestiario/ })).toHaveCount(0);
  // Tampoco en la pantalla Mundo, donde el GM tiene su acceso
  await ana.goto("/w/eldoria/mundo");
  await expect(ana.getByRole("heading", { name: "Más del mundo" })).toBeVisible();
  await expect(ana.getByRole("link", { name: /Calendario/ }).first()).toBeVisible();
  await expect(ana.getByRole("link", { name: /Bestiario/ })).toHaveCount(0);

  // Escribir la dirección da lo mismo que una que nunca existió
  const seen = async (url: string) => {
    await ana.goto(url);
    await ana.waitForLoadState("networkidle");
    return ana.locator("main").filter({ visible: true }).first().innerText();
  };
  const real = await seen(URL);
  expect(real).toBe(await seen("/w/eldoria/simulador"));
  expect(real).not.toContain("Bestiario");
  await seen(`${URL}?v=piezas`);
  // Ni las criaturas que el GM puso en su partida
  expect(await seen("/w/eldoria/fichas")).not.toContain(MARK);
  expect(await leaks()).toEqual([]);
  await ana.context().close();
});

test("con «Ver como…» el GM tampoco lo ve", async ({ browser }) => {
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria/mundo");
  await expect(gm.locator(`main a[href="${URL}"]`).filter({ visible: true }).first()).toBeVisible();
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  await openContext(gm, "viewAs");
  const viewAs = gm.getByLabel("Ver como");
  const lyra = await viewAs
    .locator("option", { hasText: "Lyra · Los Lobos" })
    .getAttribute("value");
  await Promise.all([
    gm.waitForResponse((response) => response.request().method() === "POST"),
    viewAs.selectOption(lyra as string),
  ]);
  await expect(gm.getByText("Estás viendo la wiki como")).toBeVisible();
  const leaks = watchLeaks(gm, [MARK, "CANARIO-bestiario"]);
  await gm.goto("/w/eldoria/mundo");
  await expect(gm.getByRole("heading", { name: "Más del mundo" })).toBeVisible();
  await expect(gm.locator(`a[href="${URL}"]`)).toHaveCount(0);
  await gm.goto(URL);
  await gm.waitForLoadState("networkidle");
  await expect(gm.getByRole("heading", { name: "Bestiario" })).toHaveCount(0);
  expect(await leaks()).toEqual([]);
  await gm.context().close();
});
