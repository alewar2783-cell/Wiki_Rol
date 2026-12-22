import { type Browser, expect, type Page, test } from "@playwright/test";
import { choosePlaythrough, currentPlaythrough, openPageMenu, playLosLobos } from "./helpers";

// Los temas e íconos de página (F7) de punta a punta, con los usuarios del seed: Ana juega a Lyra en «Los Lobos»
// (campaña «La guerra del norte»), Bruno a Tork y el GM administra. El seed trae un tema del mundo con acento #c9a24a y
// uno de la campaña que solo cambia el acento (#b04a4a) y el redondeo; y una imagen falsa, ícono de la página oculta
// «El traidor», que Ana y Bruno nunca pueden recibir. Cada flujo deja todo como estaba; si una corrida queda a medias,
// hay que recargar la base local (el seed). Ojo: guardar el tema del mundo desde el editor deja guardados TODOS sus
// colores (iguales a los de antes, pero escritos): se ve igual; solo el seed los tenía a medias.
const PASSWORD = "wiki-local-1234"; // solo existe en la base local (supabase/seed.sql)
const WORLD_ACCENT = "#c9a24a";
const CAMPAIGN_ACCENT = "#b04a4a";
const FACTORY_ACCENT = "#e2a44f";
const FACTORY_LINK = "#7fb4ff";
const NEW_LINK = "#12ab34";
const ICON_ASSET = "e1d00000-0000-4000-8000-000000000f77";
const HIDDEN_TITLE = "CANARIO-b27d90e5";
const VESNA = "/w/eldoria/p/capitana-vesna-00000115";
const PUERTO = "/w/eldoria/p/puerto-niebla-00000102";

async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/panel");
}

async function person(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
  await signIn(page, email);
  return page;
}

/** Apunta las respuestas que contengan alguno de los textos vigilados (se revisan al final). */
function watchLeaks(page: Page, markers: string[]) {
  const leaks: string[] = [];
  const reads: Promise<void>[] = [];
  page.on("requestfinished", (request) => {
    reads.push(
      (async () => {
        const response = await request.response().catch(() => null);
        const body = await response?.text().catch(() => "");
        if (markers.some((marker) => body?.includes(marker)))
          leaks.push(`${response?.status()} ${request.url()}`);
      })(),
    );
  });
  return async () => {
    await Promise.all(reads);
    return leaks;
  };
}

/** El valor que tiene ahora una variable de color del tema en la página. */
const cssVar = (page: Page, name: string) =>
  page.evaluate(
    (variable) =>
      getComputedStyle(document.documentElement).getPropertyValue(variable).trim().toLowerCase(),
    name,
  );

async function openWorld(page: Page, path = "/w/eldoria") {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

/** El editor de temas de Ajustes, listo para usarse. */
async function themeEditor(gm: Page) {
  await openWorld(gm, "/w/eldoria/ajustes?s=aspecto");
  // Aspecto abre en la galería («Elegir»): el editor está en «Editar»
  await gm
    .getByRole("group", { name: "Elegir o editar el tema" })
    .getByRole("button", { name: "Editar", exact: true })
    .click();
  const editor = gm.getByTestId("theme-editor");
  await expect(editor).toBeVisible({ timeout: 20_000 });
  return editor;
}

async function saveTheme(editor: ReturnType<Page["getByTestId"]>) {
  await editor.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(editor.getByText("Guardado.")).toBeVisible({ timeout: 20_000 });
}

/** Elige la partida en curso del GM y espera a que el servidor la guarde (elegir antes de tiempo no llega a guardarse). */
async function chooseCurrent(gm: Page, name: string) {
  await choosePlaythrough(gm, name || null);
  await gm.reload();
  await gm.waitForLoadState("networkidle");
}

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

let gm: Page;
let ana: Page;
let bruno: Page;

test.beforeAll(async ({ browser }) => {
  gm = await person(browser, "gm@wiki.local");
  ana = await person(browser, "ana@wiki.local");
  bruno = await person(browser, "bruno@wiki.local");
});

test.afterAll(async () => {
  await Promise.all([gm, ana, bruno].map((page) => page?.context().close()));
});

test("Temas: el GM cambia el mundo y Ana lo ve al recargar, sin perder el acento de su campaña", async () => {
  await openWorld(ana);
  expect(await cssVar(ana, "--wiki-link")).not.toBe(NEW_LINK);
  expect(await cssVar(ana, "--wiki-accent")).toBe(CAMPAIGN_ACCENT);

  const editor = await themeEditor(gm);
  const previous = await editor.getByLabel("Enlaces", { exact: true }).inputValue();
  await editor.getByLabel("Enlaces", { exact: true }).fill(NEW_LINK);
  await saveTheme(editor);

  await openWorld(ana);
  expect(await cssVar(ana, "--wiki-link")).toBe(NEW_LINK);
  // la campaña conserva lo suyo aunque cambie el mundo
  expect(await cssVar(ana, "--wiki-accent")).toBe(CAMPAIGN_ACCENT);

  // el GM lo deja como estaba
  await editor.getByLabel("Enlaces", { exact: true }).fill(previous);
  await saveTheme(editor);
  await openWorld(ana);
  expect(await cssVar(ana, "--wiki-link")).toBe(previous);
  expect(previous).toBe(FACTORY_LINK);
});

test("Temas: Ana ve el acento de la campaña y el GM sin partida en curso, el del mundo", async () => {
  await openWorld(ana);
  expect(await cssVar(ana, "--wiki-accent")).toBe(CAMPAIGN_ACCENT);

  // El test pone él mismo la partida en curso (en una base limpia el GM no tiene ninguna) y deja la que había.
  await openWorld(gm);
  const original = await currentPlaythrough(gm);
  await playLosLobos(gm);
  try {
    await expect.poll(() => cssVar(gm, "--wiki-accent")).toBe(CAMPAIGN_ACCENT);
    await chooseCurrent(gm, "");
    await expect.poll(() => cssVar(gm, "--wiki-accent")).toBe(WORLD_ACCENT);
  } finally {
    await openWorld(gm);
    await chooseCurrent(gm, original);
  }
});

test("Temas: el interruptor personal vuelve al aspecto estándar y de nuevo al tema", async () => {
  await openWorld(ana);
  expect(await cssVar(ana, "--wiki-accent")).toBe(CAMPAIGN_ACCENT);
  // Está en Cuenta, Preferencias: «Usar el tema de cada mundo»
  const useWorld = async () => {
    await ana
      .getByRole("button", { name: "Cuenta", exact: true })
      .filter({ visible: true })
      .first()
      .click();
    return ana.getByRole("switch", { name: "Usar el tema de cada mundo" });
  };
  try {
    const sw = await useWorld();
    await expect(sw).toBeChecked();
    await sw.click();
    await expect.poll(() => cssVar(ana, "--wiki-accent")).toBe(FACTORY_ACCENT);
  } finally {
    await openWorld(ana);
    const sw = await useWorld();
    if ((await sw.getAttribute("aria-checked")) === "false") await sw.click();
  }
  await expect.poll(() => cssVar(ana, "--wiki-accent")).toBe(CAMPAIGN_ACCENT);
});

test("Temas: exportar baja un .json válido y una importación rota avisa del error", async () => {
  const editor = await themeEditor(gm);
  const download = gm.waitForEvent("download");
  await editor.getByRole("button", { name: "Exportar", exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("tema-eldoria.json");
  const stream = await file.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const exported = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  expect(exported.wikiRolTheme).toBe(1);
  expect(exported.colors.accent).toBe(WORLD_ACCENT);
  expect(exported.background.assetId).toBeUndefined();

  await editor.locator('input[type="file"][aria-label="Importar"]').setInputFiles({
    name: "roto.json",
    mimeType: "application/json",
    buffer: Buffer.from("esto no es un tema"),
  });
  await expect(editor.getByRole("alert")).toContainText("no es un tema");
  // nada cambió: no hay nada por guardar
  await expect(editor.getByRole("button", { name: "Guardar", exact: true })).toBeDisabled();
});

test("Temas: el GM pone un ícono a una página y Ana lo ve en la mención", async () => {
  await openWorld(gm, PUERTO);
  await openPageMenu(gm, "Cambiar el ícono");
  await gm.getByRole("button", { name: "Faro", exact: true }).click();
  await expect(gm.locator('header [data-page-icon="faro"]').first()).toBeVisible({
    timeout: 20_000,
  });
  await openWorld(ana, VESNA);
  await expect(
    ana
      .getByRole("main")
      .locator("a.mention", { hasText: "Puerto Niebla" })
      .first()
      .locator('use[href$="#faro"]'),
  ).toHaveCount(1);

  await openPageMenu(gm, "Cambiar el ícono");
  await gm.getByText("Más: usar un emoji").click();
  await gm.getByLabel("Emoji", { exact: true }).fill("⚓");
  await gm.getByRole("button", { name: "Poner emoji" }).click();
  await expect(gm.getByRole("button", { name: "Cambiar el ícono" }).first()).toHaveText("⚓", {
    timeout: 20_000,
  });
  try {
    await openWorld(ana, VESNA);
    await expect(
      ana.getByRole("main").locator("a.mention", { hasText: "Puerto Niebla" }).first(),
    ).toContainText("⚓");
  } finally {
    await openWorld(gm, PUERTO);
    await openPageMenu(gm, "Cambiar el ícono");
    await gm.getByRole("button", { name: "Quitar ícono" }).click();
    await expect(gm.getByRole("button", { name: "Cambiar el ícono" }).first()).not.toHaveText(
      "⚓",
      {
        timeout: 20_000,
      },
    );
  }
});

test("Temas (canario): el ícono de una página oculta nunca llega a Ana ni a Bruno", async () => {
  const anaLeaks = watchLeaks(ana, [ICON_ASSET, HIDDEN_TITLE]);
  const brunoLeaks = watchLeaks(bruno, [ICON_ASSET, HIDDEN_TITLE]);
  const gmSeen = watchLeaks(gm, [ICON_ASSET]);

  for (const player of [ana, bruno]) {
    await openWorld(player);
    await openWorld(player, VESNA);
    // el «???» de la mención oculta no lleva imagen ni título
    await expect(player.getByText("???").first()).toBeVisible();
    await expect(player.locator("a.mention img")).toHaveCount(0);
    await openWorld(player, "/w/eldoria/catalogo");
    // la búsqueda
    await openWorld(player, PUERTO);
    await player.keyboard.press("Control+k");
    await player.keyboard.type("traidor");
    await player.waitForTimeout(1500);
    await player.keyboard.press("Escape");
    // y pedir la imagen directamente no da nada
    const direct = await player.request.get(`/w/eldoria/imagen/${ICON_ASSET}`, { maxRedirects: 0 });
    expect(direct.status()).toBe(404);
  }

  // control: el GM sí la recibe en lo que ve
  await openWorld(gm, VESNA);
  await openWorld(gm, "/w/eldoria/p/el-traidor-canario-b27d90e5-oculta-00000112");
  await gm.waitForTimeout(1000);

  expect(await anaLeaks()).toEqual([]);
  expect(await brunoLeaks()).toEqual([]);
  expect((await gmSeen()).length).toBeGreaterThan(0);
});
