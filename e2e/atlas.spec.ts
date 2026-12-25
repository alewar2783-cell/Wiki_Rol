import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { strToU8, zipSync } from "fflate";
import { person, playLosLobos, removeMap, watchLeaks } from "./helpers";

// «Importar atlas» de punta a punta, con el mundo de ejemplo de la herramienta (scripts/mapas): los archivos suben de verdad a
// Storage. Después el GM descubre un reino y a Ana, que tiene el mapa abierto, le aparece sin recargar.
const MAPS = join(__dirname, "../scripts/mapas/mapas");
const read = (path: string) => JSON.parse(readFileSync(join(MAPS, path), "utf8"));
const KEYS = ["mundo", "bosque", "ciudad"]; // de afuera hacia adentro
const NAMES = KEYS.map((key) => read(`${key}/receta.json`).nombre as string);
const [ROOT, INNER] = NAMES as [string, string];
const KINGDOM = "Reino del Bosque"; // la zona que contiene al segundo mapa
const SECRET = "Isla escondida";
const NOT_FOUND = "Página no encontrada";

/** El mismo .zip que arma «Llevar a la wiki» (`para_la_wiki`, en kit/servidor.py). */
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
  const atlas = { version: 1, atlas: { mapas: read("atlas.json").mapas }, mapas };
  files["atlas.json"] = strToU8(JSON.stringify(atlas));
  return Buffer.from(zipSync(files, { level: 0 }));
}

const drawing = (page: Page) => page.getByRole("application", { name: `Mapa: ${ROOT}.` });
const search = (page: Page) => page.getByRole("searchbox", { name: "Buscar un lugar" });
const result = (page: Page, name: string) =>
  page.getByRole("listitem").getByRole("button", { name, exact: true });
const trail = (page: Page) => page.getByRole("navigation", { name: "Dónde estás" });

/** Borra los mapas del ejemplo que haya, de adentro hacia afuera. */
async function removeAtlas(gm: Page) {
  for (const name of NAMES.toReversed()) {
    await gm.goto("/w/eldoria/mapas");
    await expect(gm.getByRole("button", { name: "Importar atlas" })).toBeVisible();
    const link = gm.getByRole("link", { name }).first();
    if (!(await link.count())) continue;
    await link.click();
    await gm.waitForURL(/\/mapas\/[0-9a-f-]{36}$/);
    await gm.goto(`${new URL(gm.url()).pathname}?vista=imagen`);
    await removeMap(gm, name);
  }
}

// Un lugar descubierto conserva quién lo ve aunque se vuelva a importar: un segundo intento no empieza de cero
test.describe.configure({ retries: 0 });

test("el GM importa un atlas y descubre un reino; Ana lo ve aparecer sin recargar", async ({
  browser,
}, testInfo) => {
  test.setTimeout(180_000);
  const gm = await person(browser, "gm@wiki.local");
  await playLosLobos(gm);

  // ── Importar ──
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
  await gm.waitForURL(/\/mapas\/[0-9a-f-]{36}$/, { timeout: 90_000 });
  const url = new URL(gm.url()).pathname;
  await expect(gm.getByRole("heading", { name: ROOT, level: 1 })).toBeVisible();
  await expect(drawing(gm)).toBeVisible();

  // ── Todo entra oculto ──
  const ana = await person(browser, "ana@wiki.local");
  const leaks = watchLeaks(ana, [KINGDOM, SECRET]);
  await ana.goto(url);
  await expect(ana.getByText(NOT_FOUND)).toBeVisible();

  // ── Con el mapa de afuera a la vista, los lugares siguen ocultos: ni el nombre le llega ──
  await gm.getByRole("button", { name: "Mostrar el mapa" }).click();
  await expect(gm.getByText("Los Lobos todavía no ve este mapa.")).toHaveCount(0);
  const ground = ana.waitForResponse(
    // (desde Storage, o la que entrega el service worker con la dirección de la wiki)
    (response) => /\/w\/eldoria\/mapa\/|\/world-assets\//.test(response.url()) && response.ok(),
    { timeout: 30_000 },
  );
  await ana.goto(url);
  await expect(drawing(ana)).toBeVisible();
  await ground;
  await search(ana).fill(KINGDOM);
  await expect(ana.getByText("No hay ningún lugar con ese nombre.")).toBeVisible();
  await ana.waitForLoadState("networkidle"); // (ya escucha los avisos)
  expect(await leaks()).toEqual([]);

  // ── Descubrir: a Ana le aparece, con la búsqueda que ya tenía escrita ──
  await search(gm).fill(KINGDOM);
  await result(gm, KINGDOM).click();
  await expect(gm.getByText("Oculto para los jugadores")).toBeVisible();
  await gm.getByRole("button", { name: "Descubrir para Los Lobos" }).click();
  await expect(gm.getByRole("button", { name: "Ocultar para Los Lobos" })).toBeVisible();
  await expect(result(ana, KINGDOM)).toBeVisible({ timeout: 20_000 });

  // ── Acercarse: entra al mapa de adentro ──
  await result(ana, KINGDOM).click();
  await ana.getByRole("button", { name: "Acercarse", exact: true }).click();
  await expect(trail(ana).getByRole("button")).toHaveText([ROOT, INNER]);
  await expect(ana.getByRole("button", { name: /para Los Lobos$/ })).toHaveCount(0); // sin herramientas del GM
  await ana.screenshot({ path: testInfo.outputPath("atlas-escritorio.png") });

  // ── En un celular de 375 px ──
  await ana.setViewportSize({ width: 375, height: 812 });
  await expect(drawing(ana)).toBeVisible();
  const box = (await drawing(ana).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  expect(box.height).toBeGreaterThan(300);
  expect(await ana.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await ana.screenshot({ path: testInfo.outputPath("atlas-375-cerca.png") });
  await ana.getByRole("button", { name: "Cerrar", exact: true }).click();

  // Con dos dedos: juntarlos aleja hasta salir del mapa de adentro, y separarlos vuelve a entrar
  const touch = await ana.context().newCDPSession(ana);
  await touch.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
  const pinch = async (from: number, to: number) => {
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    // Uno arriba del otro: a los costados están los botones de acercar
    const at = (gap: number) => [-1, 1].map((side, id) => ({ x, y: y + side * gap, id }));
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(from) });
    for (let i = 1; i <= 20; i++) {
      const touchPoints = at(from + ((to - from) * i) / 20);
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints });
    }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await pinch(150, 15);
  await expect(trail(ana)).toHaveCount(0);
  await pinch(10, 150);
  await expect(trail(ana).getByRole("button")).toHaveText([ROOT, INNER]);
  await touch.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await ana.getByRole("button", { name: "Ver todo" }).click();
  await expect(trail(ana)).toHaveCount(0);
  await ana.screenshot({ path: testInfo.outputPath("atlas-375-lejos.png") });
  await expect(ana.getByText("No se pudo cargar una parte del mapa")).toHaveCount(0);

  // ── Ocultarlo otra vez también le llega sin recargar ──
  await gm.getByRole("button", { name: "Ocultar para Los Lobos" }).click();
  await expect(gm.getByRole("button", { name: "Descubrir para Los Lobos" })).toBeVisible();
  await search(ana).fill(KINGDOM);
  await expect(ana.getByText("No hay ningún lugar con ese nombre.")).toBeVisible({
    timeout: 20_000,
  });
  await ana.context().close();

  await removeAtlas(gm);
});
