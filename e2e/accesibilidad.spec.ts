import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { buildThemeCss } from "@/lib/theme/css";
import { presetToTheme, THEME_PRESETS } from "@/lib/theme/presets";
import { openDice, openNow, openSheet, PASSWORD, playAs, signIn } from "./helpers";

// Accesibilidad (A7, NFR-05): la revisión automática de axe (WCAG 2.2 AA) en la ficha, los dados, el diario y la lectura, con el
// tema de fábrica y uno claro, y lo que axe no ve: que con el teclado se llegue, se vuelva y no se pierda el foco.
// Los colores que elige cada GM no se prueban: para eso está el aviso de contraste del editor de temas (THEME-07).
const PAGE = "/w/eldoria/p/e1d00000-0000-4000-8000-000000000";
const THEMES = ["noche-azul", "pergamino"];
const PHONE = { width: 390, height: 844 };
const PC = { width: 1400, height: 900 };

async function enter(browser: Browser, email: string, viewport = PC) {
  const page = await (await browser.newContext({ viewport })).newPage();
  await signIn(page, email);
  return page;
}

/** Llama a la base como esa persona: carga lo que en el mundo de ejemplo no está (algo privado, un objeto). */
async function call(email: string, name: string, args: object): Promise<string> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) process.loadEnvFile(".env.local");
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  await client.auth.signInWithPassword({ email, password: PASSWORD });
  const { data, error } = await client.rpc(name, args);
  expect(error).toBeNull();
  if (name === "create_journal_entry") {
    const block = { type: "paragraph", visibility: "private", content: {}, position: "a0" };
    const written = await client
      .from("blocks")
      .insert({ ...block, world_id: "e1d00000-0000-4000-8000-000000000001", page_id: data });
    expect(written.error).toBeNull();
  }
  return data as string;
}

/** Viste la página con uno de los estilos listos, sin tocar el tema guardado (Eldoria trae uno que no llega a AA). */
async function wear(page: Page, preset: string) {
  const theme = THEME_PRESETS.find(({ id }) => id === preset)!;
  const css = buildThemeCss(presetToTheme(theme), "eldoria").replace(/[;}]/g, " !important$&");
  await page.evaluate((text) => {
    const id = "tema-de-prueba";
    const style = document.getElementById(id) ?? document.createElement("style");
    style.id = id;
    style.textContent = `${text}*{transition:none!important;animation:none!important}`;
    document.head.append(style);
  }, css);
}

/** Lo que axe encuentra mal, en una línea por elemento. */
async function problems(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    // Compara con lo que se dibuja aunque esté oculto para el lector: la inicial del mundo, «Ctrl K», el 20 del dado
    .disableRules(["label-content-name-mismatch"])
    .analyze();
  return violations.flatMap(({ id, nodes }) =>
    nodes
      // Lo que tapa a medias un botón flotante se destapa al bajar: no es un botón chico
      .filter(({ failureSummary }) => !failureSummary?.includes("partially obscured"))
      .map(({ target, any }) => `${id}: ${target.join(" ")} (${any[0]?.message ?? ""})`),
  );
}
async function check(page: Page, place: string, themes = THEMES) {
  for (const theme of themes) {
    await wear(page, theme);
    expect.soft(await problems(page), `${place}, ${theme}`).toEqual([]);
  }
}

const subpages = (page: Page) => page.getByRole("tablist", { name: "Subpáginas de la ficha" });

test("La lectura y el diario pasan la revisión", async ({ browser }) => {
  test.setTimeout(120_000);
  const bruno = await enter(browser, "bruno@wiki.local");
  for (const id of ["102", "115"]) {
    await bruno.goto(PAGE + id);
    await expect(bruno.locator("article").filter({ visible: true }).first()).toBeVisible();
    await check(bruno, `lectura ${id}`);
  }
  const chapter = await call("bruno@wiki.local", "create_journal_entry", {
    p_participation_id: "e1d00000-0000-4000-8000-0000000000f3",
    p_title: "Con algo privado",
  });
  await bruno.goto(`/w/eldoria/p/${chapter}`);
  await expect(bruno.locator("[contenteditable=true]").first()).toBeVisible();
  await check(bruno, "diario");
  await bruno.context().close();
});

test("La ficha y los dados pasan la revisión, y se usan con el teclado", async ({ browser }) => {
  test.setTimeout(240_000);
  const ana = await enter(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria");
  // Lo primero que se alcanza saltea la barra y la lista de páginas
  await expect(ana.getByRole("link", { name: "Saltar al contenido" })).toBeAttached();
  await expect(ana.getByRole("main")).toBeVisible();
  await ana.keyboard.press("Tab");
  await expect(ana.getByRole("link", { name: "Saltar al contenido" })).toBeFocused();
  await ana.keyboard.press("Enter");
  await expect(ana.getByRole("main")).toBeFocused();

  await playAs(ana, "Lyra · Los Lobos");
  await openSheet(ana, "Lyra");
  await ana.waitForURL("**/fichas/**");
  const [sheetId] = ana.url().split("/").at(-1)!.split("?");
  await call("ana@wiki.local", "create_sheet_item", { p_sheet_id: sheetId, p_name: "Cuerda" });
  await ana.reload();
  await openNow(ana);
  const tabs = subpages(ana).getByRole("tab");
  await expect(tabs.first()).toBeVisible();
  for (const tab of await tabs.all()) {
    await tab.click();
    await check(ana, `ficha, ${await tab.textContent()}`);
  }
  await tabs.last().focus();
  await ana.keyboard.press("ArrowRight");
  await expect(tabs.first()).toBeFocused();
  await ana.keyboard.press("Enter");
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");

  const dock = await openDice(ana);
  await dock.getByText("Más opciones").click();
  await dock.getByRole("button", { name: "Tirar 1d20" }).click();
  await expect(dock.getByRole("status")).toContainText("1d20");
  await dock.locator("summary").last().click();
  await check(ana, "dados");
  const sheet = ana.url();
  await ana.context().close();

  // En el celular los dados son una hoja: el foco entra, no se escapa a lo que tapa, y Escape lo devuelve
  const phone = await enter(browser, "ana@wiki.local", PHONE);
  await phone.goto(sheet);
  await expect(subpages(phone)).toBeVisible();
  await check(phone, "ficha en el celular", ["noche-azul"]);
  const opener = phone
    .getByRole("button", { name: "Dados", exact: true })
    .filter({ visible: true })
    .first();
  await opener.focus();
  await phone.keyboard.press("Enter");
  const box = phone.getByRole("complementary", { name: "Dados", exact: true });
  await expect(box).toBeFocused();
  await check(phone, "dados en el celular", ["noche-azul"]);
  await phone.keyboard.press("Shift+Tab");
  await expect(box).toBeFocused();
  await phone.keyboard.press("Escape");
  await expect(box).toBeHidden();
  await expect(opener).toBeFocused();
  await phone.context().close();
});

test("El GM escribe y la app sin conexión también pasan la revisión", async ({ browser }) => {
  test.setTimeout(120_000);
  const gm = await enter(browser, "gm@wiki.local");
  await gm.goto(`${PAGE}107`);
  await expect(gm.locator("[contenteditable=true]").first()).toBeVisible();
  await check(gm, "editar una página");
  await gm.context().close();

  const ana = await enter(browser, "ana@wiki.local", PHONE);
  await ana.goto("/sin-internet");
  const toggle = ana.getByRole("switch", { name: "Mi ficha", exact: true });
  await toggle.click();
  await expect(toggle).toBeEnabled({ timeout: 60_000 });
  await expect
    .poll(() => ana.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
  await ana.context().setOffline(true);
  await ana.goto("/panel");
  await ana.getByRole("button", { name: /^Lyra/ }).click();
  await ana.getByRole("button", { name: "Tirar STR", exact: true }).first().click();
  expect.soft(await problems(ana), "ficha sin conexión").toEqual([]);
  await ana.getByRole("button", { name: "Inicio", exact: true }).click();
  expect.soft(await problems(ana), "inicio sin conexión").toEqual([]);
  await ana.getByRole("button", { name: "Dados", exact: true }).click();
  expect.soft(await problems(ana), "dados sin conexión").toEqual([]);
  await ana.context().close();
});
