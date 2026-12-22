import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { openPageMenu, person, shown, signIn } from "./helpers";

// El CSV de colecciones (F12b) de punta a punta, con el Bestiario del seed. El GM baja el CSV, sube uno armado en Node (una
// criatura con otro Nivel y una criatura nueva), mira la vista previa, aplica y comprueba la tabla. Cada prueba deja el
// Bestiario como estaba (el canario cuenta sus criaturas): devuelve el Nivel y manda la criatura nueva a la papelera en
// `afterEach`, que corre aunque la prueba falle.
const GM = "gm@wiki.local";
const ANA = "ana@wiki.local";
const BESTIARY = "/w/eldoria/p/e1d00000-0000-4000-8000-000000000201";

// (títulos únicos: en la base local pueden quedar restos de una ejecución cortada)
const run = Date.now().toString(36);
const EXISTING = "Lobo de hielo";
const NEW_TITLE = `E2E CSV ${run}`;
const NEW_LEVEL = "7";
const CHANGED_LEVEL = "77";

const SEARCH = "Buscar en la colección…";

async function openBestiary(page: Page) {
  await page.goto(BESTIARY);
  await page.waitForLoadState("networkidle"); // un clic antes de tiempo no llega
  await expect(shown(page).getByRole("table", { name: "Bestiario" })).toBeVisible();
}

/** Sube un CSV (con BOM y `;`, como lo guarda Excel) al diálogo de importación, abriéndolo si hace falta. */
async function uploadCsv(page: Page, content: string) {
  const dialog = page.getByRole("dialog", { name: "Importar CSV" });
  if (!(await dialog.isVisible())) {
    await shown(page).getByRole("button", { name: "Importar CSV" }).click();
  }
  await expect(dialog).toBeVisible();
  await dialog.locator("input[type=file]").setInputFiles({
    name: "bestiario.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`\uFEFF${content}`, "utf8"),
  });
  return dialog;
}

let cleanup: (() => Promise<void>) | null = null;
test.afterEach(async () => {
  const pending = cleanup;
  cleanup = null;
  await pending?.();
});

test("el GM exporta el Bestiario, importa cambios y una criatura nueva, y repetir no crea nada", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, GM);
  await openBestiary(page);

  // Exportar: archivo con BOM, cabecera con las columnas y una criatura del seed
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    shown(page).getByRole("button", { name: "Exportar CSV" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^Bestiario-\d{4}-\d{2}-\d{2}\.csv$/);
  const exported = await readFile(await download.path(), "utf8");
  expect(exported.charCodeAt(0)).toBe(0xfeff);
  const lines = exported.slice(1).split("\r\n");
  const header = (lines[0] ?? "").split(";");
  expect(header.slice(0, 3)).toEqual(["Nombre", "Tipo", "Nivel"]);
  const original = lines.find((line) => line.startsWith(`${EXISTING};`));
  expect(original).toBeTruthy();
  const originalLevel = (original ?? "").split(";")[header.indexOf("Nivel")] ?? "";
  expect(originalLevel).toMatch(/^\d+$/);

  // Desde acá cualquier falla deja el Bestiario ensuciado: se limpia siempre
  cleanup = async () => {
    await openBestiary(page);
    const search = shown(page).getByRole("textbox", { name: SEARCH });
    // 1) Devuelve el Nivel de la criatura del seed
    const dialog = await uploadCsv(page, `Nombre;Nivel\r\n${EXISTING};${originalLevel}\r\n`);
    await dialog.getByRole("button", { name: "Aplicar" }).click();
    await expect(dialog.getByText(/^Listo: 0 creadas, 1 actualizadas/)).toBeVisible();
    await dialog.getByRole("button", { name: "Cerrar" }).click();
    // 2) Manda la criatura nueva (si llegó a crearse) a la papelera
    await openBestiary(page);
    await search.fill(NEW_TITLE);
    const link = shown(page).getByRole("table", { name: "Bestiario" }).getByRole("link", {
      name: NEW_TITLE,
    });
    await page.waitForTimeout(500); // el filtro de la tabla no es instantáneo
    if (await link.count()) {
      await link.click();
      // Hasta que se abra la criatura, el menú a la vista sería el del Bestiario
      await expect(shown(page).getByRole("heading", { name: NEW_TITLE, level: 1 })).toBeVisible();
      await openPageMenu(page, "Más ajustes");
      const trash = page.getByRole("button", { name: "Mandar a la papelera" });
      await expect(trash).toBeVisible();
      const entryUrl = page.url();
      await trash.click();
      await expect(page).not.toHaveURL(entryUrl);
      await page.waitForLoadState("networkidle");
    }
  };

  // Importar: una celda cambiada (Nivel) y una fila nueva
  const csv =
    "Nombre;Tipo;Nivel\r\n" +
    `${EXISTING};;${CHANGED_LEVEL}\r\n` + // Tipo vacío: no borra el que ya tiene
    `${NEW_TITLE};Dragón;${NEW_LEVEL}\r\n`;
  const dialog = await uploadCsv(page, csv);
  await expect(dialog.getByRole("status").first()).toHaveText("Crea 1, actualiza 1, 0 saltadas");
  await dialog.getByRole("button", { name: "Aplicar" }).click();
  await expect(dialog.getByText("Listo: 1 creadas, 1 actualizadas, 0 con error.")).toBeVisible();

  // Una segunda importación del mismo archivo ya no crea nada
  await uploadCsv(page, csv);
  await expect(dialog.getByRole("status").first()).toHaveText(/^Crea 0, actualiza 2, 0 saltadas$/);
  await dialog.getByRole("button", { name: "Cerrar" }).click();

  // La tabla muestra el cambio y la criatura nueva
  await openBestiary(page);
  const table = shown(page).getByRole("table", { name: "Bestiario" });
  const search = shown(page).getByRole("textbox", { name: SEARCH });
  await search.fill(EXISTING);
  await expect(table.getByRole("row").filter({ hasText: EXISTING })).toContainText(CHANGED_LEVEL);
  await search.fill(NEW_TITLE);
  const created = table.getByRole("row").filter({ hasText: NEW_TITLE });
  await expect(created).toHaveCount(1);
  await expect(created).toContainText("Dragón");
  await expect(created).toContainText(NEW_LEVEL);
});

test("un jugador no ve los botones de exportar ni de importar CSV", async ({ browser }) => {
  const ana = await person(browser, ANA);
  await ana.goto(BESTIARY);
  await ana.waitForLoadState("networkidle");
  await expect(shown(ana).getByRole("table", { name: "Bestiario" })).toBeVisible();
  await expect(ana.getByRole("button", { name: "Exportar CSV" })).toHaveCount(0);
  await expect(ana.getByRole("button", { name: "Importar CSV" })).toHaveCount(0);
  await ana.context().close();
});
