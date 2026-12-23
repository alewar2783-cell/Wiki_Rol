import { expect, type Page, test } from "@playwright/test";
import { person, shown, watchLeaks, editPage } from "./helpers";

// Plantillas de página: se editan en un borrador con el editor de siempre, el menú «Tarjeta» las encuentra por tipo y, al
// guardar un cambio, se elige si se suma a las páginas que ya existen (y se puede deshacer). Un jugador no se entera de nada.
const stamp = Date.now().toString(36);
const NAME = `Ciudadela ${stamp}`;
const SETTINGS = "/w/eldoria/ajustes?s=plantillas";
const row = (page: Page) => page.getByRole("listitem", { name: NAME, exact: true });

async function addField(page: Page, label: string) {
  const infobox = shown(page).getByRole("complementary", { name: "Infobox" });
  await infobox.getByRole("button", { name: "Añadir propiedad" }).click();
  await infobox.getByPlaceholder("Nombre (p. ej. Rango)").fill(label);
  await infobox.getByRole("button", { name: "Añadir", exact: true }).click();
  await expect(infobox.getByRole("button", { name: `Más opciones de «${label}»` })).toBeVisible();
}

test("editar una plantilla en borrador, sumar lo que falta a una página que ya existe y deshacerlo", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const gm = await person(browser, "gm@wiki.local");
  gm.on("dialog", (dialog) => void dialog.accept());

  await gm.goto(SETTINGS);
  await gm.getByRole("button", { name: "Plantilla nueva" }).click();
  const create = gm.getByRole("form", { name: "Plantilla nueva" });
  await create.getByLabel("Nombre").fill(NAME);
  await create.getByLabel("Tipo").selectOption({ label: "Lugar" });
  await create.getByRole("button", { name: "Crear y editar" }).click();

  const bar = gm.getByRole("region", { name: `Estás editando la plantilla ${NAME}` });
  await expect(bar).toBeVisible();
  const draftUrl = gm.url();
  await addField(gm, "Clima");
  await bar.getByRole("button", { name: "Guardar plantilla" }).click();
  await gm.waitForURL(/\/ajustes/);
  await expect(row(gm)).toContainText("1 dato");
  await expect(row(gm)).toContainText("La habitual");

  // El menú «Tarjeta» la encuentra por su tipo, aunque no se llame «Lugar»
  await gm.goto("/w/eldoria/tableros");
  const tools = gm.getByRole("toolbar", { name: "Crear", exact: true });
  await tools.getByRole("button", { name: "Tarjeta", exact: true }).click();
  const menu = gm.getByRole("dialog", { name: "Tarjeta", exact: true });
  await menu.getByRole("button", { name: "Lugar", exact: true }).click();
  await menu.getByLabel("Título").fill(`Bastión ${stamp}`);
  await menu.getByRole("button", { name: "Crear", exact: true }).click();
  await gm.waitForURL(/\/p\//);
  await expect(gm.getByRole("heading", { level: 1, name: `Bastión ${stamp}` })).toBeVisible();
  const pageUrl = gm.url();
  const field = (label: string) =>
    shown(gm).getByRole("button", { name: `Más opciones de «${label}»` });
  await expect(field("Clima")).toBeVisible();

  // Un dato nuevo en la plantilla: pregunta dónde aplicarlo
  await gm.goto(SETTINGS);
  await gm.getByRole("button", { name: `Editar la plantilla ${NAME}` }).click();
  await expect(bar).toBeVisible();
  await addField(gm, "Quién manda");
  await bar.getByRole("button", { name: "Guardar plantilla" }).click();
  const ask = gm.getByRole("dialog", { name: /¿Dónde lo aplico\?/ });
  await expect(ask.getByRole("radio", { name: /Solo en las tarjetas nuevas/ })).toBeChecked();
  await ask.getByRole("radio", { name: /También en las que ya existen: 1/ }).check();
  await expect(ask).toContainText("+ Quién manda");
  await ask.getByRole("button", { name: "Guardar y agregar en 1" }).click();
  await gm.waitForURL(/\/ajustes/);
  await expect(row(gm)).toContainText("Último agregado: datos ocultos en 1 página.");
  await gm.goto(pageUrl);
  await editPage(gm);
  await expect(field("Quién manda")).toBeVisible();

  await gm.goto(SETTINGS);
  await gm
    .getByRole("button", { name: `Deshacer el último agregado de la plantilla ${NAME}` })
    .click();
  await expect(row(gm)).toContainText("Deshecho.");
  await gm.goto(pageUrl);
  await editPage(gm);
  await expect(field("Clima")).toBeVisible();
  await expect(field("Quién manda")).toHaveCount(0);

  // Un borrador abierto: para Ana esa dirección no existe
  await gm.goto(SETTINGS);
  await gm.getByRole("button", { name: `Editar la plantilla ${NAME}` }).click();
  await expect(bar).toBeVisible();
  const openDraft = gm.url();
  expect(openDraft).not.toBe(draftUrl);

  const ana = await person(browser, "ana@wiki.local");
  const leaks = watchLeaks(ana, ["CANARIO-", "000000009101", NAME]);
  await ana.goto(openDraft);
  await expect(ana.locator("body")).not.toContainText(NAME);
  // «Puerto Niebla» salió de la plantilla del canario y Ana la ve
  await ana.goto("/w/eldoria/p/e1d00000-0000-4000-8000-000000000102");
  await expect(ana.getByRole("heading", { level: 1, name: "Puerto Niebla" })).toBeVisible();
  await ana.goto(SETTINGS);
  await ana.waitForLoadState("networkidle");
  expect(await leaks()).toEqual([]);
  await ana.context().close();

  await gm.goto(SETTINGS);
  await gm.getByRole("button", { name: `Borrar la plantilla ${NAME}` }).click();
  await expect(row(gm)).toHaveCount(0);
  await gm.context().close();
});
