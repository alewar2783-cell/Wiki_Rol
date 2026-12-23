import { expect, type Page, test } from "@playwright/test";
import {
  closeContext,
  createPageFromList,
  openContext,
  openGmTools,
  person,
  playLosLobos,
  tree,
} from "./helpers";

// Filtro de vista por partida (solo GM): con «Los Lobos» en curso, la lista y la búsqueda muestran lo de esa partida y lo
// del mundo, no lo de «Solo de Ana». «Todas las partidas» (apagado por defecto) lo muestra todo. No es un permiso.
const run = Date.now().toString(36);
const LOBOS = `Nota de Lobos ${run}`;
const ANA = `Nota de Ana ${run}`;

/** Crea una página (nace oculta) y le pone el ámbito de esa partida con las herramientas del GM. */
async function pageOfPlaythrough(gm: Page, title: string, playthrough: string) {
  await createPageFromList(gm, title);
  // Hasta que no se abra la página nueva, el selector visible sería el de la anterior
  await gm.waitForURL((url) => url.pathname.includes(title.toLowerCase().replaceAll(" ", "-")));
  await openGmTools(gm, "Ámbito");
  const scope = gm.getByLabel(/Ámbito/).filter({ visible: true });
  await expect(scope).toBeVisible();
  const value = await scope
    .locator("option", { hasText: `De la partida ${playthrough} (` })
    .getAttribute("value");
  // La acción lleva el ámbito elegido en sus datos: se espera a ESA respuesta y no a otro envío cualquiera
  await Promise.all([
    gm.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        (response.request().postData() ?? "").includes(value as string),
    ),
    scope.selectOption(value as string),
  ]);
  // Al ser de una partida, su dirección pasa a /p/<partida>/<título>: recargar antes sería la dirección vieja
  const home = playthrough.toLowerCase().replaceAll(" ", "-");
  await gm.waitForURL((url) => url.pathname.includes(`/p/${home}/`));
  // Se espera a que quede guardado de verdad: se recarga hasta que la página muestre ese ámbito
  await expect
    .poll(async () => {
      await gm.reload();
      await openGmTools(gm, "Ámbito"); // siempre arrancan cerradas
      return gm
        .getByLabel(/Ámbito/)
        .filter({ visible: true })
        .inputValue();
    })
    .toBe(value);
}

test("el GM ve solo la partida en curso y puede pedir todas", async ({ browser }) => {
  test.setTimeout(150_000);
  const gm = await person(browser, "gm@wiki.local");
  await playLosLobos(gm);
  await closeContext(gm);

  await pageOfPlaythrough(gm, LOBOS, "Los Lobos");
  await pageOfPlaythrough(gm, ANA, "Solo de Ana");

  // Con «Los Lobos» en curso (modo por defecto): la nota de Ana no está en la lista
  await gm.goto("/w/eldoria");
  await gm.waitForLoadState("networkidle");
  await expect(tree(gm).getByRole("link", { name: LOBOS })).toBeVisible();
  await expect(tree(gm).getByRole("link", { name: ANA })).toHaveCount(0);

  // «Todas las partidas» la devuelve
  await openContext(gm);
  const all = gm.getByLabel("Todas las partidas").filter({ visible: true });
  await expect(all).not.toBeChecked();
  await Promise.all([
    gm.waitForResponse((response) => response.request().method() === "POST"),
    all.check(),
  ]);
  await gm.reload();
  await expect(tree(gm).getByRole("link", { name: ANA })).toBeVisible();

  // Y al apagarlo vuelve a quedar solo la partida en curso
  await openContext(gm);
  await Promise.all([
    gm.waitForResponse((response) => response.request().method() === "POST"),
    gm.getByLabel("Todas las partidas").filter({ visible: true }).uncheck(),
  ]);
  await gm.reload();
  await expect(tree(gm).getByRole("link", { name: ANA })).toHaveCount(0);
  await expect(tree(gm).getByRole("link", { name: LOBOS })).toBeVisible();
  await gm.context().close();
});
