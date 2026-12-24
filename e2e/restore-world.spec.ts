import { readFile, writeFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { strToU8, unzipSync, type Zippable, zipSync } from "fflate";
import { remapText } from "@/lib/restore/ids";
import { PASSWORD, person, signIn } from "./helpers";

// Restaurar un mundo desde su ZIP (T9), de punta a punta: Eldoria se exporta, se restaura y se vuelve a exportar, y los dos
// ZIP dicen lo mismo. Los archivos del seed son filas sin nada guardado: el test le agrega al ZIP dos de verdad.
const GM = "gm@wiki.local";
const ANA = "ana@wiki.local";
const RESTORE = "/mundos/restaurar";
const NAME = "Eldoria (restaurado)";
const WEBP = Buffer.from("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA", "base64");

/** De qué cuelga cada fila que puede quedar suelta, si otra prueba mandó algo a la papelera. */
const HANGING: Record<string, Record<string, string>> = {
  blocks: { page_id: "pages" },
  effect_lines: { ability_id: "sheet_abilities", item_id: "sheet_items" },
  infobox_images: { page_id: "pages" },
  links: { source_page_id: "pages" },
  mention_aliases: { block_id: "blocks" },
  page_property_values: { page_id: "pages" },
  sheet_ability_uses: { ability_id: "sheet_abilities" },
  sheet_tab_pages: { page_id: "pages" },
};

type Row = Record<string, unknown>;
type Files = Record<string, Uint8Array>;
const json = <T>(files: Files, name: string) =>
  JSON.parse(new TextDecoder().decode(files[name])) as T;
const rowsOf = (files: Files, table: string) => json<Row[]>(files, `datos/${table}.json`);

async function exportWorld(page: Page, slug: string): Promise<Files> {
  await page.goto(`/w/${slug}/ajustes?s=datos`);
  await page.getByRole("button", { name: "Exportar mundo" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Empezar" }).click(),
  ]);
  return unzipSync(new Uint8Array(await readFile(await download.path())));
}

/** Borra del todo lo que dejaron estas pruebas, con los permisos del GM: no les cambia el panel a las demás. */
async function cleanUp() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) process.loadEnvFile(".env.local");
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  expect(
    (await client.auth.signInWithPassword({ email: GM, password: PASSWORD })).error,
  ).toBeNull();
  const pending = await client.rpc("my_world_restore");
  if (pending.data) {
    await client.rpc("discard_world_restore", { p_world_id: pending.data.world_id });
  }
  const { data: worlds } = await client.from("worlds").select("id").eq("name", NAME);
  for (const { id } of worlds ?? []) {
    expect((await client.rpc("trash_world", { p_world_id: id })).error).toBeNull();
    expect((await client.rpc("purge_world", { p_world_id: id })).error).toBeNull();
  }
}
test.beforeEach(cleanUp);
test.afterEach(cleanUp);

async function choose(page: Page, files: Files, path: string) {
  await writeFile(path, zipSync(files as Zippable, { level: 1 }));
  await page.locator('input[type="file"]').setInputFiles(path);
}

const discard = async (page: Page) => {
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Descartar" }).click();
  await expect(page.getByRole("heading", { name: "Restauración sin terminar" })).toHaveCount(0);
};

/** Lo que cambia a propósito al restaurar: usuarios, fechas de creación y el orden de los conjuntos. */
function comparable(table: string, rows: Row[]): string[] {
  return rows
    .map((row) => {
      const out: Row = {};
      for (const [key, value] of Object.entries(row)) {
        if (/^owner_id$|(^|_)user_id$|^(created|updated|uploaded|resolved)_(by|at)$/.test(key))
          continue;
        out[key] =
          /^(eff_)?visible_to$/.test(key) && Array.isArray(value) ? value.toSorted() : value;
      }
      // Los de verdad los dice el almacenamiento, no el ZIP
      if (table === "assets") delete out.size_bytes;
      // Un número que da la base al guardar
      if (typeof row.id === "number") delete out.id;
      // La carpeta del diario queda solo para el GM hasta que el personaje tenga jugador
      if (row.kind === "folder" && row.journal_participation_id) {
        delete out.visibility;
        delete out.eff_visibility;
      }
      return JSON.stringify(out);
    })
    .sort();
}

test("Eldoria se restaura igual, con sus archivos, y nadie la ve hasta que termina", async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  await signIn(page, GM);
  // Sin los archivos que hayan subido otras pruebas de la misma corrida: acá van tres elegidos
  const before: Files = Object.fromEntries(
    Object.entries(await exportWorld(page, "eldoria")).filter(
      ([name]) => !name.startsWith("archivos/"),
    ),
  );
  expect(json<{ schemaVersion: string }>(before, "manifest.json").schemaVersion).toMatch(
    /^\d{14}$/,
  );

  // Un mapa y un audio de verdad, y uno que dice ser una imagen y no lo es
  const assets = rowsOf(before, "assets");
  const [image, fake] = assets.filter((one) => String(one.storage_path).endsWith(".webp"));
  const audio = assets.find((one) => String(one.storage_path).endsWith(".mp3"));
  if (!image || !fake || !audio) throw new Error("El seed cambió: faltan archivos");
  // Las imágenes que subieron otras pruebas tienen miniatura, pero su archivo no va en este ZIP
  for (const one of assets) one.thumb_path = null;
  image.thumb_path = String(image.storage_path).replace(/\.webp$/, "_thumb.webp");
  const zip: Files = {
    ...before,
    "datos/assets.json": strToU8(JSON.stringify(assets)),
    [`archivos/${image.id}.webp`]: WEBP,
    [`archivos/${fake.id}.webp`]: strToU8("<script>alert(1)</script>"),
    [`archivos/${audio.id}.mp3`]: strToU8("ID3 audio de prueba"),
  };

  await page.goto("/panel");
  await page.getByRole("link", { name: "Restaurar desde un respaldo" }).click();
  await choose(page, zip, info.outputPath("eldoria.zip"));
  await expect(page.getByRole("heading", { name: "Respaldo de «Eldoria»" })).toBeVisible();
  await expect(page.getByText(/fichas, 3 archivos/)).toBeVisible();
  await page.screenshot({ path: info.outputPath("resumen.png") });

  // Se corta la conexión con las filas y una imagen ya cargadas: queda a medias, y se sigue desde ahí
  const audioUploads = /\/upload\/sign\/.*\.mp3/;
  await page.route(audioUploads, (route) => route.abort());
  await page.getByRole("button", { name: "Restaurar", exact: true }).click();
  await expect(page.getByText(/Se cortó la restauración/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "Restauración sin terminar" })).toBeVisible();
  await page.unroute(audioUploads);
  await page.getByRole("button", { name: "Seguir", exact: true }).click();
  await expect(page.getByRole("heading", { name: `«${NAME}» está listo` })).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByText("Personajes que esperan jugador")).toBeVisible();
  await expect(page.getByText(`${assets.length - 2} archivos sin subir`)).toBeVisible();
  await page.screenshot({ path: info.outputPath("listo.png") });
  await page.getByRole("link", { name: "Abrir el mundo" }).click();
  await page.waitForURL(/\/w\/eldoria-restaurado/);
  const slug = new URL(page.url()).pathname.split("/")[2]!;

  const after = await exportWorld(page, slug);
  const worldId = (files: Files) =>
    json<{ world: { id: string } }>(files, "manifest.json").world.id;
  const [oldId, newWorld] = [worldId(before), worldId(after)];
  expect(newWorld).not.toBe(oldId);
  expect(rowsOf(after, "world_members")).toHaveLength(1);
  const names = Object.keys(before).filter((name) => name.startsWith("datos/"));
  for (const name of names) {
    const table = name.slice("datos/".length, -".json".length);
    if (table === "world_members") continue;
    const old = JSON.parse(
      remapText(new TextDecoder().decode(zip[name]), oldId, newWorld),
    ) as Row[];
    if (table === "worlds") {
      Object.assign(old[0]!, { name: NAME, slug });
    }
    // Lo que cuelga de algo que está en la papelera no vuelve: eso no viaja en el ZIP
    const parents = Object.entries(HANGING[table] ?? {}).map(
      ([key, from]) => [key, new Set(rowsOf(after, from).map((one) => one.id))] as const,
    );
    const kept = old.filter((one) => parents.every(([key, ids]) => !one[key] || ids.has(one[key])));
    expect.soft(comparable(table, rowsOf(after, table)), table).toEqual(comparable(table, kept));
  }
  const files = Object.entries(after).filter(([name]) => name.startsWith("archivos/"));
  const id = (one: Row) => remapText(String(one.id), oldId, newWorld);
  expect(files.map(([name]) => name).sort()).toEqual(
    [`archivos/${id(image)}.webp`, `archivos/${id(audio)}.mp3`].sort(),
  );
  expect(Buffer.from(after[`archivos/${id(image)}.webp`]!)).toEqual(WEBP);
});

test("un ZIP alterado no deja nada a la vista", async ({ page }, info) => {
  test.setTimeout(120_000);
  await signIn(page, GM);
  const zip = await exportWorld(page, "eldoria");
  const pages = rowsOf(zip, "pages");
  const withPages = (rows: Row[]): Files => ({
    ...zip,
    "datos/pages.json": strToU8(JSON.stringify(rows)),
  });

  // Una fila de otro mundo: ni siquiera empieza
  await page.goto(RESTORE);
  // Un archivo elegido antes de que la pantalla responda se pierde
  await page.waitForLoadState("networkidle");
  const stranger = { ...pages[0], world_id: "11111111-1111-4111-8111-111111111111" };
  await choose(page, withPages([stranger, ...pages.slice(1)]), info.outputPath("ajeno.zip"));
  await expect(page.getByText(/El respaldo está dañado/)).toBeVisible();

  // Un dato que solo la base sabe que no es válido: se corta y no se ve nada
  const broken = pages.map((one) => ({ ...one, visibility: "todos-y-nadie" }));
  await choose(page, withPages(broken), info.outputPath("roto.zip"));
  await page.getByRole("button", { name: "Restaurar", exact: true }).click();
  await expect(page.getByText(/tiene datos que no son válidos/)).toBeVisible({ timeout: 60_000 });
  await page.goto("/panel");
  await expect(page.getByRole("heading", { name: "Restauración sin terminar" })).toBeVisible();
  await expect(page.locator("[data-hub-world]").filter({ hasText: "restaurado" })).toHaveCount(0);

  // Se sigue solo con el mismo ZIP, o se descarta
  await page.getByRole("link", { name: "Seguir o descartar" }).click();
  await choose(page, zip, info.outputPath("otro.zip"));
  await expect(page.getByText(/no es el ZIP con el que empezaste/)).toBeVisible();
  await discard(page);
});

test("quien no puede crear mundos no puede restaurar", async ({ browser }) => {
  const ana = await person(browser, ANA);
  await expect(ana.getByRole("link", { name: "Restaurar desde un respaldo" })).toHaveCount(0);
  await ana.goto(RESTORE);
  await expect(ana.locator('input[type="file"]')).toHaveCount(0);
  await ana.context().close();
});
