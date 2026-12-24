import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { strToU8, zipSync } from "fflate";
import { person, removeMap } from "./helpers";

// Editar un atlas adentro de la wiki, con el mundo de ejemplo de la herramienta: renombrar, mover, quitar, deshacer, el
// guardado solo, la pregunta cuando otra pestaña cambió el mapa, y volver a importar sin pisar lo editado.
const MAPS = join(__dirname, "../scripts/mapas/mapas");
const read = (path: string) => JSON.parse(readFileSync(join(MAPS, path), "utf8"));
const KEYS = ["mundo", "bosque", "ciudad"]; // de afuera hacia adentro
const NAMES = KEYS.map((key) => read(`${key}/receta.json`).nombre as string);
const ROOT = NAMES[0]!;
type Place = { id: string; nombre: string };
const places = read("mundo/receta.json").lugares as Place[];
const inside = read("atlas.json").mapas as Record<string, { lugar?: string }>;
const held = new Set(Object.values(inside).map((map) => map.lugar));
// Dos lugares con nombre propio y sin mapa adentro
const [FIRST, SECOND] = places
  .filter((one) => !held.has(one.id) && places.filter((p) => p.nombre === one.nombre).length === 1)
  .map((one) => one.nombre) as [string, string];
const RENAMED = "Puerto de prueba";

function atlasZip(): Buffer {
  const files: Record<string, Uint8Array> = {};
  const mapas: Record<string, unknown> = {};
  for (const key of KEYS) {
    mapas[key] = { receta: read(`${key}/receta.json`), islas: read(`${key}/islas.json`) };
    files[`suelos/${key}.webp`] = readFileSync(join(MAPS, key, "suelo.webp"));
    for (const name of readdirSync(join(MAPS, key))) {
      const island = /^isla-(\w+)\.webp$/.exec(name)?.[1];
      if (island) files[`islas/${key}-${island}.webp`] = readFileSync(join(MAPS, key, name));
    }
  }
  files["atlas.json"] = strToU8(
    JSON.stringify({ version: 1, atlas: { mapas: read("atlas.json").mapas }, mapas }),
  );
  return Buffer.from(zipSync(files, { level: 0 }));
}

async function chooseFile(gm: Page): Promise<Locator> {
  await gm.goto("/w/eldoria/mapas");
  const form = gm.getByRole("form", { name: "Importar mapas que se acercan" });
  await expect(async () => {
    if (!(await form.isVisible())) await gm.getByRole("button", { name: "Importar atlas" }).click();
    await expect(form).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await form
    .getByLabel("Archivo del atlas")
    .setInputFiles({ name: "atlas.zip", mimeType: "application/zip", buffer: atlasZip() });
  await form.getByRole("button", { name: "Importar", exact: true }).click();
  return form;
}
const atMap = (gm: Page) => gm.waitForURL(/\/mapas\/[0-9a-f-]{36}$/, { timeout: 90_000 });

const drawing = (page: Page) => page.getByRole("application", { name: `Mapa: ${ROOT}.` });
const bar = (page: Page) => page.getByRole("toolbar", { name: "Editar" });
const saved = (page: Page) => bar(page).getByText("Todo guardado", { exact: true });
const saving = (page: Page) => bar(page).getByText("Guardando…", { exact: true });
const nameField = (page: Page) => page.getByLabel("Nombre", { exact: true });

/** Elige un lugar buscándolo: el visor lo deja en el centro. */
async function choose(page: Page, name: string) {
  // Recién abierta, la página puede perder lo escrito antes de terminar de cargar
  await expect(async () => {
    await page.getByRole("searchbox", { name: "Buscar un lugar" }).fill(name);
    const found = page.getByRole("listitem").getByRole("button", { name, exact: true });
    await found.click({ timeout: 2_000 });
    await expect(nameField(page)).toHaveValue(name, { timeout: 2_000 });
  }).toPass();
}
/** Lo busca y dice si está. */
async function finds(page: Page, name: string, found: boolean) {
  await page.getByRole("searchbox", { name: "Buscar un lugar" }).fill(name);
  const result = page.getByRole("listitem").getByRole("button", { name, exact: true });
  await expect(result).toHaveCount(found ? 1 : 0);
  await page.getByRole("searchbox", { name: "Buscar un lugar" }).fill("");
}

test("el GM edita un atlas en la wiki y nada se pisa sin preguntar", async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const gm = await person(browser, "gm@wiki.local");
  await chooseFile(gm);
  await atMap(gm);
  const url = new URL(gm.url()).pathname;

  // ── Renombrar y mover ──
  await gm.getByRole("link", { name: "Editar", exact: true }).click();
  await expect(drawing(gm)).toBeVisible();
  await expect(saved(gm)).toBeVisible();
  await choose(gm, FIRST);
  await nameField(gm).fill(RENAMED);
  await nameField(gm).press("Enter");
  await expect(saving(gm)).toBeVisible();
  await expect(saved(gm)).toBeVisible();
  await gm.waitForTimeout(1500); // el viaje de la cámara
  await gm.screenshot({ path: testInfo.outputPath("editor-elegido.png") });

  const undo = gm.getByRole("button", { name: "Deshacer" });
  const box = (await drawing(gm).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await gm.mouse.move(x, y - 6);
  await gm.mouse.down();
  await gm.mouse.move(x + 60, y + 30, { steps: 6 });
  await gm.mouse.up();
  await expect(saving(gm)).toBeVisible(); // se movió el lugar, no el mapa
  await expect(saved(gm)).toBeVisible();
  await gm.screenshot({ path: testInfo.outputPath("editor-movido.png") });

  // ── Quitar, y deshacer con el teclado ──
  await choose(gm, SECOND);
  await gm.getByRole("button", { name: "Quitar", exact: true }).click();
  await finds(gm, SECOND, false);
  await expect(saved(gm)).toBeVisible();
  await undo.click();
  await finds(gm, SECOND, true);
  await expect(saved(gm)).toBeVisible();

  // ── Poner un lugar: queda elegido, con el cursor en su nombre ──
  await gm.getByRole("button", { name: "Poner", exact: true }).click();
  await gm.getByRole("button", { name: "Faro", exact: true }).click();
  await gm.mouse.click(x + 150, y + 60);
  await expect(nameField(gm)).toBeFocused();
  await nameField(gm).fill("Faro de prueba");
  await nameField(gm).press("Enter");
  await expect(gm.getByText("Oculto para los jugadores")).toBeVisible();
  await finds(gm, "Faro de prueba", true);

  // ── Pintar paisaje y borrarlo ──
  await gm.getByRole("button", { name: "Pincel", exact: true }).click();
  await gm.getByRole("button", { name: "Montañas", exact: true }).click();
  await gm.mouse.move(x + 40, y + 140);
  await gm.mouse.down();
  await gm.mouse.move(x + 260, y + 160, { steps: 12 });
  await gm.screenshot({ path: testInfo.outputPath("editor-pincel.png") });
  await gm.mouse.up();
  await expect(saving(gm)).toBeVisible(); // algo se pintó
  await expect(saved(gm)).toBeVisible();
  await gm.getByRole("button", { name: "Goma", exact: true }).click();
  await gm.mouse.move(x + 40, y + 140);
  await gm.mouse.down();
  await gm.mouse.move(x + 260, y + 160, { steps: 12 });
  await gm.mouse.up();
  await expect(saving(gm)).toBeVisible(); // y algo se borró
  await expect(saved(gm)).toBeVisible();

  // ── Un camino entre los dos lugares, y una zona dibujada a mano ──
  await gm.getByRole("button", { name: "Trazar", exact: true }).click();
  await gm.mouse.click(x, y - 6);
  await gm.mouse.click(x + 60, y - 40);
  await gm.mouse.click(x + 150, y + 54);
  await expect(gm.getByRole("heading", { name: "Camino", exact: true })).toBeVisible();
  await expect(gm.getByText("Arrastra un punto blanco para cambiar la forma")).toBeVisible();
  await expect(saved(gm)).toBeVisible();
  await gm.screenshot({ path: testInfo.outputPath("editor-camino.png") });
  // Una muralla: tres esquinas, y tocar la primera la cierra
  await gm.getByRole("button", { name: "Trazar", exact: true }).click();
  await gm.getByRole("button", { name: "Muralla", exact: true }).click();
  await gm.mouse.click(x + 60, y - 160);
  await gm.mouse.click(x + 170, y - 160);
  await gm.mouse.click(x + 120, y - 90);
  await gm.mouse.click(x + 60, y - 160);
  await expect(gm.getByRole("heading", { name: "Muralla", exact: true })).toBeVisible();
  await gm.getByLabel("Como las del castillo").check();
  await expect(saved(gm)).toBeVisible();
  await gm.screenshot({ path: testInfo.outputPath("editor-muralla.png") });
  await gm.getByRole("button", { name: "Zona", exact: true }).click();
  await gm.mouse.move(x - 250, y - 60);
  await gm.mouse.down();
  await gm.mouse.move(x - 120, y - 80, { steps: 8 });
  await gm.mouse.move(x - 110, y + 40, { steps: 8 });
  await gm.mouse.move(x - 240, y + 50, { steps: 8 });
  await gm.mouse.up();
  await expect(nameField(gm)).toHaveValue("Zona nueva");
  await nameField(gm).fill("Zona de prueba");
  await nameField(gm).press("Enter");
  await expect(saved(gm)).toBeVisible();
  await gm.screenshot({ path: testInfo.outputPath("editor-zona.png") });
  // Tirar del primer punto estira el borde
  await gm.mouse.move(x - 250, y - 60);
  await gm.mouse.down();
  await gm.mouse.move(x - 290, y - 90, { steps: 6 });
  await gm.mouse.up();
  await expect(saving(gm)).toBeVisible();
  await expect(saved(gm)).toBeVisible();
  await finds(gm, "Zona de prueba", true);

  // ── Otra pestaña lo cambia: acá no se pisa, se pregunta ──
  const other = await gm.context().newPage();
  await other.goto(`${url}?vista=editar`);
  await choose(other, SECOND);
  await nameField(other).fill("Desde la otra pestaña");
  await nameField(other).press("Enter");
  await expect(saved(other)).toBeVisible();
  await choose(gm, SECOND);
  await gm.getByRole("button", { name: "Más grande" }).click();
  const conflict = gm.getByRole("alert").filter({ hasText: "en otra pestaña" });
  await expect(conflict).toBeVisible();
  await gm.screenshot({ path: testInfo.outputPath("editor-aviso.png") });
  await conflict.getByRole("button", { name: "Traer lo último" }).click();
  await expect(conflict).toHaveCount(0);
  await finds(gm, "Desde la otra pestaña", true);
  await other.close();

  // ── Versiones ──
  await gm.getByRole("button", { name: "Versiones" }).click();
  await expect(gm.getByText("Antes de editar").first()).toBeVisible();
  await gm.screenshot({ path: testInfo.outputPath("editor-versiones.png") });

  // ── «Listo»: el visor ya tiene lo nuevo ──
  await gm.getByRole("button", { name: "Listo" }).click();
  await atMap(gm);
  await finds(gm, RENAMED, true);

  // ── Volver a importar pregunta, y conservar no pisa ──
  const form = await chooseFile(gm);
  await expect(form.getByText(/se edit(ó|aron) en la wiki/)).toBeVisible();
  await gm.screenshot({ path: testInfo.outputPath("importar-editado.png") });
  await form.getByRole("button", { name: "Conservar lo editado" }).click();
  await atMap(gm);
  await finds(gm, RENAMED, true);

  // ── En un celular, el editor lo dice y deja volver ──
  await gm.setViewportSize({ width: 375, height: 812 });
  await gm.goto(`${url}?vista=editar`);
  await expect(gm.getByText("El editor de mapas necesita una computadora")).toBeVisible();
  await gm.setViewportSize({ width: 1280, height: 720 });

  // ── Limpiar: se borran de adentro hacia afuera ──
  for (const name of NAMES.toReversed()) {
    await gm.goto("/w/eldoria/mapas");
    await gm.getByRole("link", { name }).first().click();
    await atMap(gm);
    await gm.goto(`${new URL(gm.url()).pathname}?vista=imagen`);
    await removeMap(gm, name);
  }
});
