import { expect, type Page, test } from "@playwright/test";
import { openLobosSettings, person, shown } from "./helpers";

// La plantilla del resumen de sesión: se elige por partida y la página de resumen nace con ella. Sin plantilla, en blanco.
const NAME = `Acta ${Date.now().toString(36)}`;
const picker = (page: Page) => page.getByLabel("Plantilla del resumen de Los Lobos");
const end = (page: Page) => page.getByRole("button", { name: "Terminar la sesión de Los Lobos" });
const start = (page: Page) => page.getByRole("button", { name: "Iniciar sesión en Los Lobos" });
const lootField = (page: Page) =>
  shown(page).getByRole("button", { name: "Más opciones de «Botín»" });

/** Empieza la sesión siguiente de Los Lobos, abre su resumen y la deja terminada. */
async function startAndOpenSummary(gm: Page) {
  const dialog = await openLobosSettings(gm);
  await expect(start(gm).or(end(gm))).toBeVisible();
  if (await end(gm).isVisible()) await end(gm).click();
  await start(gm).click();
  await expect(end(gm)).toBeVisible();
  const href = await dialog
    .getByRole("listitem")
    .filter({ hasText: "en curso" })
    .getByRole("link", { name: "Resumen" })
    .getAttribute("href");
  await end(gm).click();
  await expect(start(gm)).toBeVisible();
  await gm.goto(href as string);
  await expect(gm.getByRole("heading", { level: 1, name: /^Sesión \d+/ })).toBeVisible();
}

test("el resumen de la sesión nace con la plantilla de la partida, o en blanco si no tiene", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const gm = await person(browser, "gm@wiki.local");

  await gm.goto("/w/eldoria/ajustes?s=plantillas");
  await gm.getByRole("button", { name: "Plantilla nueva" }).click();
  const create = gm.getByRole("form", { name: "Plantilla nueva" });
  await create.getByLabel("Nombre").fill(NAME);
  await create.getByLabel("Tipo").selectOption({ label: "Sesión" });
  await create.getByRole("button", { name: "Crear y editar" }).click();
  const bar = gm.getByRole("region", { name: `Estás editando la plantilla ${NAME}` });
  await expect(bar).toBeVisible();
  const infobox = shown(gm).getByRole("complementary", { name: "Infobox" });
  await infobox.getByRole("button", { name: "Añadir propiedad" }).click();
  await infobox.getByPlaceholder("Nombre (p. ej. Rango)").fill("Botín");
  await infobox.getByRole("button", { name: "Añadir", exact: true }).click();
  await expect(lootField(gm)).toBeVisible();
  await bar.getByRole("button", { name: "Guardar plantilla" }).click();
  await gm.waitForURL(/\/ajustes/);

  await openLobosSettings(gm);
  await picker(gm).selectOption({ label: NAME });
  await expect(picker(gm)).toBeEnabled();
  await startAndOpenSummary(gm);
  await expect(lootField(gm)).toBeVisible();

  await openLobosSettings(gm);
  // La elección quedó guardada
  await expect(picker(gm).locator("option:checked")).toHaveText(NAME);
  await picker(gm).selectOption({ label: "Ninguna (en blanco)" });
  await expect(picker(gm)).toBeEnabled();
  await startAndOpenSummary(gm);
  await expect(lootField(gm)).toHaveCount(0);
});
