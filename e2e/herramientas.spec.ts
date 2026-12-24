import { type Browser, expect, type Page, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { openSection } from "./helpers";

// El apartado Herramientas, los dados en grande y «Linkear páginas».
const PASSWORD = "wiki-local-1234"; // solo existe en la base local (supabase/seed.sql)
const run = Date.now().toString(36);

async function person(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/panel");
  return page;
}

test("Herramientas: cada persona ve lo suyo, y Mazmorras está en Mundo", async ({ browser }) => {
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria/herramientas");
  const main = gm.locator('section[data-panel="0"]');
  for (const name of [/^Dados/, /^Música/, /^Ruleta/, /^Solicitudes/]) {
    await expect(main.getByRole("link", { name })).toBeVisible();
  }
  await gm.goto("/w/eldoria/mundo");
  await expect(main.getByRole("link", { name: /^Mazmorras/ })).toBeVisible();
  await expect(main.getByRole("link", { name: /^Música/ })).toHaveCount(0);

  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria/herramientas");
  const hers = ana.locator('section[data-panel="0"]');
  await expect(hers.getByRole("link", { name: /^Dados/ })).toBeVisible();
  await expect(ana.locator('a[href$="/musica"], a[href$="/simulador"]')).toHaveCount(0);
  await ana.waitForLoadState("networkidle");
  await openSection(ana, "Herramientas");
  await expect(ana.locator('a[href$="/musica"], a[href$="/simulador"]')).toHaveCount(0);
});

test("Dados en grande: tira una sola vez y es la misma bandeja que la de la columna", async ({
  browser,
}) => {
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria/dados");
  await ana.waitForLoadState("networkidle");
  const stage = ana.locator("[data-dice-stage]");
  const name = `Prueba ${run}`;
  await stage.getByLabel("Fórmula de la tirada").fill("1d6+2");
  await stage.getByLabel("Nombre de la tirada").fill(name);
  await stage.getByRole("button", { name: /^Tirar/ }).click();
  const log = stage.getByRole("region", { name: "Registro de la partida" });
  await expect(log.getByText(name)).toHaveCount(1, { timeout: 15_000 });
  // La columna sigue estando, con el mismo resultado
  const dock = ana.getByRole("complementary", { name: "Dados", exact: true });
  await expect(dock.getByRole("region", { name: "Registro de la partida" })).toContainText(name);
});

/** Dos tarjetas con nombre propio de esta corrida: una que ven todos y una oculta. */
async function twoCards(seen: string, hidden: string) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) process.loadEnvFile(".env.local");
  const gm = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  await gm.auth.signInWithPassword({ email: "gm@wiki.local", password: PASSWORD });
  const base = { world_id: "e1d00000-0000-4000-8000-000000000001", kind: "page", position: "a9" };
  const { error } = await gm.from("pages").insert([
    { ...base, title: seen, visibility: "all" },
    { ...base, title: hidden, visibility: "gm" },
  ]);
  expect(error).toBeNull();
}

test("Linkear páginas: pregunta una por una, enlaza sin cambiar lo escrito y no ofrece lo oculto", async ({
  browser,
}) => {
  const [seen, hidden] = [`Muelle ${run}`, `Cripta ${run}`];
  await twoCards(seen, hidden);
  const written = seen.toUpperCase();
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria/diario");
  await ana.waitForLoadState("networkidle");
  const open = ana.getByRole("button", { name: /Abrir mi diario|Empezar/ });
  if (await open.first().isVisible()) await open.first().click();
  const editor = ana.locator("[data-block-canvas] [contenteditable=true]").last();
  // Un diario sin nada escrito no tiene dónde hacer clic: una nota rápida abre el primer capítulo
  const note = ana.getByRole("form", { name: "Nota rápida" }).getByRole("textbox");
  await expect(editor.or(note).first()).toBeVisible({ timeout: 15_000 });
  if (!(await editor.isVisible())) {
    await note.fill("Empezamos.");
    await ana.getByRole("button", { name: "Anotar" }).click();
  }
  await expect(editor).toBeVisible({ timeout: 15_000 });
  await editor.click({ position: { x: 4, y: 8 } }); // al principio: en el medio puede haber un enlace
  await ana.keyboard.press("End");
  await ana.keyboard.press("Enter");
  await ana.keyboard.type(`Del ${hidden} volvimos al ${written} con noticias.`);
  await ana.getByRole("button", { name: "Linkear páginas" }).click();
  const helper = ana.getByRole("region", { name: "Linkear páginas" });
  await expect(helper).toBeVisible({ timeout: 15_000 });
  const pick = helper.getByRole("button", { name: `Enlazar con «${seen}»` });
  for (let i = 0; i < 20 && !(await pick.isVisible()); i += 1) {
    await expect(helper.getByRole("button", { name: hidden })).toHaveCount(0);
    await helper.getByRole("button", { name: "Saltar" }).click();
  }
  await pick.click();
  await expect(helper.getByRole("button", { name: hidden })).toHaveCount(0);
  const row = ana.locator("[data-block-canvas] [id^=b-]").filter({ hasText: written }).last();
  await expect(row.locator("a.mention")).toContainText(written);
  await expect(ana.getByText("Autoguardado", { exact: true })).toBeVisible({ timeout: 15_000 });
  await ana.reload();
  await expect(row.locator("a.mention")).toContainText(written, { timeout: 15_000 });
});
