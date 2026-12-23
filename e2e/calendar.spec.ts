import { expect, type Page, test } from "@playwright/test";
import { person, playAsLyra, shown, signIn, watchLeaks, editPage } from "./helpers";

// Los calendarios (F11a) de punta a punta, con los usuarios del seed. El seed trae el «Calendario de Eldoria» con dos
// lunas: «Selene» y la secreta «Ira CANARIO-…», que a un jugador no le llega ni en la pantalla ni en ninguna respuesta.
// Cada prueba borra lo que crea (la columna del Bestiario cambiaría lo que espera el canario): lo hace en `afterEach`, que
// corre aunque la prueba se haya pasado de tiempo.

const GM = "gm@wiki.local";
const ANA = "ana@wiki.local";

const CALENDAR = "/w/eldoria/calendario";
const SETTINGS = "/w/eldoria/ajustes/calendarios";
const PAGE = "/w/eldoria/p/e1d00000-0000-4000-8000-000000000102"; // «Puerto Niebla», visible para todos
const BESTIARY = "/w/eldoria/p/e1d00000-0000-4000-8000-000000000201";

// (títulos únicos: en la base local pueden quedar restos de una ejecución cortada)
const run = Date.now().toString(36);

/** La pantalla «Calendario», ya lista, con el detalle del primer día del año 1 abierto. */
async function openFirstDay(page: Page) {
  await page.goto(CALENDAR);
  await expect(page.getByRole("heading", { name: "Calendario", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle"); // un clic antes de tiempo no llega
  // Abre en el «hoy» de la partida: se va al año 1, donde las dos lunas están nuevas
  await page.getByRole("button", { name: "Ir a fecha" }).click();
  await page.getByRole("spinbutton", { name: "Año" }).fill("1");
  await page.getByRole("combobox", { name: "Mes" }).selectOption({ label: "Albor" });
  await page.getByRole("button", { name: "Ir", exact: true }).click();
  await page.locator("main [data-view] button").first().click();
  return page.locator("main section");
}

/**
 * Hace algo que guarda y espera a que salga el pedido y vuelva su respuesta (sin `finished()`: las de Next pueden quedar
 * abiertas). Después, cada prueba espera a que la pantalla deje de atenuarse: una respuesta tardía pisa lo que se escribe.
 */
async function saving(page: Page, action: () => Promise<unknown>) {
  await Promise.all([page.waitForResponse((one) => one.request().method() === "POST"), action()]);
}

let cleanup: (() => Promise<void>) | null = null;
test.afterEach(async () => {
  const pending = cleanup;
  cleanup = null;
  await pending?.();
});

test("el GM ve las dos lunas y crea un calendario; Ana pone el suyo sin la secreta", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const gm = await person(browser, GM);
  const ana = await person(browser, ANA);
  const leaks = watchLeaks(ana);

  const detail = await openFirstDay(gm);
  await expect(detail).toContainText("Selene: nueva");
  await expect(detail).toContainText("Ira CANARIO-6b1d9f3a-luna: nueva");

  // El GM crea un calendario (arranca con el ejemplo) y después lo borra
  const name = `E2E calendario ${run}`;
  await gm.goto(SETTINGS);
  await gm.waitForLoadState("networkidle");
  await gm.getByRole("button", { name: "Nuevo calendario" }).click();
  await gm.getByRole("textbox", { name: "Nombre", exact: true }).fill(name);
  await gm.getByRole("button", { name: "Guardar" }).click();
  const row = gm.getByRole("main").getByRole("listitem").filter({ hasText: name });
  await expect(row).toBeVisible();

  // Ana lo puede elegir, y de las lunas solo recibe Selene
  const anaDetail = await openFirstDay(ana);
  await expect(anaDetail).toContainText("Selene: nueva");
  await expect(anaDetail).not.toContainText("Ira");
  await ana.getByRole("combobox", { name: "Calendario" }).selectOption({ label: name });
  await ana.locator("main [data-view] button").first().click();
  await expect(ana.locator("main section")).toContainText("Selene: nueva");
  await expect(ana.locator("main section")).not.toContainText("Ira");

  // En un celular (375 px) la pantalla no se desborda, tampoco con «Ir a fecha» abierto
  await ana.setViewportSize({ width: 375, height: 812 });
  await ana.getByRole("button", { name: "Ir a fecha" }).click();
  await expect(ana.getByRole("spinbutton", { name: "Año" })).toBeVisible();
  const overflow = await ana.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  gm.on("dialog", (dialog) => void dialog.accept());
  await row.getByRole("button", { name: "Borrar" }).click();
  await expect(row).toHaveCount(0);

  expect(await leaks()).toEqual([]);
  await gm.context().close();
  await ana.context().close();
});

test("el GM agrega una Fecha a una página y Ana la lee escrita", async ({ browser }) => {
  test.setTimeout(90_000);
  const gm = await person(browser, GM);
  const ana = await person(browser, ANA);
  const leaks = watchLeaks(ana);
  const label = `Fundación ${run}`;
  gm.on("dialog", (dialog) => void dialog.accept());

  await gm.goto(PAGE);
  await gm.waitForLoadState("networkidle");
  await editPage(gm);
  const infobox = shown(gm).getByRole("complementary", { name: "Infobox" });
  await infobox.getByRole("button", { name: "Añadir propiedad" }).click();
  await infobox.getByPlaceholder("Nombre (p. ej. Rango)").fill(label);
  await infobox
    .getByRole("combobox", { name: "Añadir propiedad" })
    .selectOption({ label: "Fecha" });
  await infobox.getByRole("button", { name: "Añadir", exact: true }).click();
  const options = infobox.getByRole("button", { name: `Más opciones de «${label}»` });
  await expect(options).toBeVisible();
  cleanup = async () => {
    await gm.goto(PAGE);
    await gm.waitForLoadState("networkidle");
    await editPage(gm);
    await options.click();
    await infobox.getByRole("button", { name: "Eliminar", exact: true }).click();
    await expect(options).toHaveCount(0);
    await gm.context().close();
    await ana.context().close();
  };

  // la fila de la propiedad: el nombre, los campos de la fecha, quién la ve y «⋯»
  const row = options.locator("..");
  const year = row.getByRole("spinbutton", { name: "Año" });
  const day = row.getByRole("spinbutton", { name: "Día" });
  // la infobox se atenúa mientras guarda
  const idle = () => expect(infobox.locator("div.opacity-70")).toHaveCount(0);
  await year.fill("1203");
  await saving(gm, () => year.press("Enter"));
  await idle();
  await saving(gm, () => row.getByRole("combobox", { name: "Mes" }).selectOption("Brumal"));
  await idle();
  await day.fill("12");
  await saving(gm, () => day.press("Enter"));
  await idle();
  // se guardó: sigue ahí al recargar
  await gm.reload();
  await editPage(gm);
  await expect(day).toHaveValue("12");

  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(PAGE);
  await expect(shown(ana).getByRole("complementary", { name: "Infobox" })).toContainText(
    "12 de Brumal de 1203 E.H.",
  );
  expect(await leaks()).toEqual([]);
});

test("una columna Fecha en el Bestiario: se completa en dos criaturas y se ordena", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const column = `Fecha ${run}`;
  page.on("dialog", (dialog) => void dialog.accept());
  await signIn(page, GM);
  await page.goto(BESTIARY);
  await page.waitForLoadState("networkidle");
  const table = shown(page).getByRole("table", { name: "Bestiario" });
  await shown(page).getByRole("button", { name: "Añadir columna" }).click();
  await shown(page).getByPlaceholder("Nombre de la columna").fill(column);
  await shown(page)
    .getByRole("combobox", { name: "Tipo de columna" })
    .selectOption({ label: "Fecha" });
  await shown(page).getByRole("button", { name: "Añadir", exact: true }).click();
  const header = table.getByRole("columnheader").filter({ hasText: column });
  await expect(header).toBeVisible();
  cleanup = async () => {
    await page.goto(BESTIARY);
    await page.waitForLoadState("networkidle");
    await header.getByRole("button", { name: `Opciones de la columna «${column}»` }).click();
    await page
      .getByRole("dialog", { name: `Opciones de la columna «${column}»` })
      .getByRole("button", { name: "Eliminar" })
      .click();
    await expect(header).toHaveCount(0);
  };

  const search = shown(page).getByRole("textbox", { name: "Buscar en la colección…" });
  const rows = table.getByRole("row");
  for (const [title, year, text] of [
    ["Grifo de las cenizas", "900", "900 E.H."],
    ["Lobo de hielo", "15", "15 E.H."],
  ] as const) {
    await search.fill(title);
    await expect(rows).toHaveCount(2);
    // la columna nueva es la última de la fila
    const cell = rows.filter({ hasText: title }).getByRole("cell").last();
    await cell.click();
    const field = cell.getByRole("spinbutton", { name: "Año" });
    await field.fill(year);
    await saving(page, () => field.press("Enter"));
    await expect(table).not.toHaveClass(/opacity-80/);
    await search.click(); // clic fuera: se cierra
    await expect(cell).toHaveText(text);
  }
  await search.fill("");

  // Se ordena por número de día (no por texto) y las vacías quedan al final en los dos sentidos
  const sort = header.getByRole("button", { name: column, exact: true });
  await sort.click();
  await expect(header).toHaveAttribute("aria-sort", "ascending");
  await expect(rows.nth(1)).toContainText("Lobo de hielo");
  await expect(rows.nth(2)).toContainText("Grifo de las cenizas");
  await sort.click();
  await expect(header).toHaveAttribute("aria-sort", "descending");
  await expect(rows.nth(1)).toContainText("Grifo de las cenizas");
  await expect(rows.nth(2)).toContainText("Lobo de hielo");
});
