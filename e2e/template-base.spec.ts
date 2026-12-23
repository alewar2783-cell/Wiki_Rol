import { expect, test } from "@playwright/test";
import { person, playAsLyra, playLosLobos, revealToCurrent, shown, watchLeaks } from "./helpers";

// La base de fábrica: el GM la carga con un botón, volver a cargarla no repite nada, y lo que nace «solo GM» no le llega a una
// jugadora aunque la página esté revelada.
const PAGE = `Molino ${Date.now().toString(36)}`;
const NAMES = [
  "Personaje",
  "Lugar",
  "Objeto",
  "Conocimiento",
  "Mecánica",
  "Criatura",
  "Evento",
  "Facción",
];
const SETTINGS = "/w/eldoria/ajustes?s=plantillas";

test("el GM carga la base una sola vez y sus secretos no le llegan a una jugadora", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria");
  await playLosLobos(gm);
  await gm.goto(SETTINGS);
  const add = gm.getByRole("button", { name: /la base$/ });
  await add.click();
  await expect(gm.getByText(/^Listo: se sumaron \d plantillas\.$/)).toBeVisible();
  const place = gm.getByRole("listitem", { name: "Lugar", exact: true });
  await expect(place).toContainText("La habitual");
  await add.click();
  await expect(gm.getByText("Ya tenías toda la base.")).toBeVisible();
  await expect(place).toHaveCount(1);

  await gm.goto("/w/eldoria/tableros");
  const tools = gm.getByRole("toolbar", { name: "Crear", exact: true });
  await tools.getByRole("button", { name: "Tarjeta", exact: true }).click();
  const menu = gm.getByRole("dialog", { name: "Tarjeta", exact: true });
  await menu.getByRole("button", { name: "Lugar", exact: true }).click();
  await menu.getByLabel("Título").fill(PAGE);
  await menu.getByRole("button", { name: "Crear", exact: true }).click();
  await gm.waitForURL(/\/p\//);
  await expect(shown(gm).getByText("Rumores", { exact: true })).toBeVisible();
  await expect(
    shown(gm).getByText("Qué hay detrás de los rumores y qué nadie menciona."),
  ).toBeVisible();

  await revealToCurrent(gm);

  const ana = await person(browser, "ana@wiki.local");
  const leaks = watchLeaks(ana, ["CANARIO-", "Qué hay detrás de los rumores", "Una escena lista"]);
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(gm.url());
  await expect(ana.getByRole("heading", { level: 1, name: PAGE })).toBeVisible();
  await expect(shown(ana).getByText("Rumores", { exact: true })).toBeVisible();
  await expect(shown(ana).getByText("Peligro", { exact: true })).toHaveCount(0);
  await ana.waitForLoadState("networkidle");
  expect(await leaks()).toEqual([]);
  await ana.context().close();

  // Deja el mundo sin la base, como estaba
  gm.on("dialog", (dialog) => void dialog.accept());
  await gm.goto(SETTINGS);
  for (const name of NAMES) {
    // (se mira el botón y no el renglón: puede haber una mini-ficha con el mismo nombre)
    const remove = gm.getByRole("button", { name: `Borrar la plantilla ${name}`, exact: true });
    await remove.click();
    await expect(remove).toHaveCount(0);
  }
  await gm.context().close();
});
