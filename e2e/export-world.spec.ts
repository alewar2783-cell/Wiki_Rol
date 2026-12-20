import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { unzipSync } from "fflate";
import { person, signIn } from "./helpers";

// Exportar el mundo (F12a) de punta a punta, con los usuarios del seed. El GM baja el ZIP; el test lo abre en Node con
// `fflate`. Los archivos (assets) del seed son filas falsas, sin objeto en Storage: bajarlos falla y queda anotado en
// `manifest.files.missing`, así que aquí NO se exige ningún archivo dentro de `archivos/` (eso se prueba a mano con archivos
// reales: ver «Qué probar» en docs/guias/F12a-exportar-mundo.md).
const GM = "gm@wiki.local";
const ANA = "ana@wiki.local";
const SETTINGS = "/w/eldoria/ajustes?s=datos";

test("el GM exporta el mundo y el ZIP trae manifest, datos y páginas en Markdown", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, GM);
  await page.goto(SETTINGS);
  await expect(page.getByRole("heading", { name: "Respaldo" })).toBeVisible();

  await page.getByRole("button", { name: "Exportar mundo" }).click();
  await expect(page.getByText(/Este mundo pesa/)).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Empezar" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^mundo-eldoria-\d{4}-\d{2}-\d{2}\.zip$/);
  await expect(page.getByText(/Listo: se bajó mundo-eldoria-/)).toBeVisible();

  const zipPath = await download.path();
  const files = unzipSync(new Uint8Array(await readFile(zipPath)));
  const names = Object.keys(files);

  expect(names).toContain("manifest.json");
  expect(names).toContain("LEEME.txt");
  expect(names).toContain("datos/pages.json");

  const manifest = JSON.parse(new TextDecoder().decode(files["manifest.json"]));
  expect(manifest.world.slug).toBe("eldoria");
  expect(manifest.formatVersion).toBe(1);

  const pages = JSON.parse(new TextDecoder().decode(files["datos/pages.json"]));
  expect(Array.isArray(pages)).toBe(true);
  expect(pages.length).toBeGreaterThan(0);

  expect(names.some((name) => name.startsWith("paginas/") && name.endsWith(".md"))).toBe(true);

  // Lo que nunca sale del servidor hacia el ZIP
  expect(names).not.toContain("datos/audit_log.json");
  expect(names).not.toContain("datos/change_batches.json");
});

test("un jugador no ve los ajustes ni la sección «Respaldo»", async ({ browser }) => {
  const ana = await person(browser, ANA);
  await ana.goto(SETTINGS);
  await expect(ana.getByText("Página no encontrada")).toBeVisible();
  await expect(ana.getByRole("heading", { name: "Respaldo" })).toHaveCount(0);
  await ana.context().close();
});
