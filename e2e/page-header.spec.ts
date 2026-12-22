import { expect, type Page, test } from "@playwright/test";
import {
  createPageFromList,
  openContext,
  openGmTools,
  openPageMenu,
  person,
  playAsLyra,
  playLosLobos,
  mapFile,
  revealToCurrent,
  shown,
} from "./helpers";

// Los controles del GM en una página: el ícono en la cabecera, y la cápsula de abajo con la visibilidad, la imagen, compartir
// y el cajón «Herramientas del GM», siempre cerrado al llegar. Lo que un jugador NO recibe es lo que más importa acá.
const run = Date.now().toString(36);

const visibility = (page: Page) => shown(page).getByRole("button", { name: /^Visibilidad:/ });
const tools = (page: Page) => shown(page).getByRole("button", { name: "Herramientas del GM" });

/** Ningún control del GM en la página. */
async function expectNoControls(page: Page) {
  await expect(shown(page).getByRole("group", { name: "Ajustes de la página" })).toHaveCount(0);
  await expect(shown(page).getByRole("button", { name: "Cambiar el ícono" })).toHaveCount(0);
  await expect(visibility(page)).toHaveCount(0);
  await expect(tools(page)).toHaveCount(0);
  expect(await page.content()).not.toContain("Herramientas del GM");
  await expect(shown(page).getByText("Oculta", { exact: true })).toHaveCount(0);
  await expect(shown(page).getByText("Revelada a algunos")).toHaveCount(0);
}

test("El GM cambia todo desde la cabecera y un jugador no recibe ningún control", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const gm = await person(browser, "gm@wiki.local");
  await gm.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await playLosLobos(gm);
  const title = `Faro ${run}`;
  await createPageFromList(gm, title);
  const heading = shown(gm).getByRole("heading", { name: title, level: 1 });
  await expect(heading).toBeVisible();
  await expect(visibility(gm)).toHaveText("Oculta");

  // Copiar el enlace de una página oculta: sin el título y sin cambiar quién la ve
  await openPageMenu(gm, "Compartir");
  await gm.getByRole("button", { name: "Copiar enlace" }).click();
  await expect(gm.getByRole("button", { name: "Copiado" })).toBeVisible();
  const link = await gm.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/w\/eldoria\/p\/[0-9a-f]{8}$/);
  // Escape cierra y devuelve el foco al botón
  await gm.keyboard.press("Escape");
  await expect(shown(gm).getByRole("button", { name: "Compartir" })).toBeFocused();
  await gm.reload();
  await expect(visibility(gm)).toHaveText("Oculta");

  // Ícono e imagen
  // La galería: se busca en español y se elige con el teclado; al guardar se cierra
  await openPageMenu(gm, "Cambiar el ícono");
  const icons = gm.getByRole("dialog", { name: "Ícono de la página" });
  await icons.getByRole("searchbox", { name: "Buscar un ícono" }).fill("montana");
  await expect(icons.getByRole("button", { name: "Montaña" })).toBeVisible();
  await expect(icons.getByRole("button", { name: "Espada" })).toHaveCount(0);
  await icons.getByRole("searchbox").fill("arma");
  await gm.keyboard.press("Tab");
  await expect(icons.getByRole("button", { name: "Espada" })).toBeFocused();
  await gm.keyboard.press("ArrowRight");
  await expect(icons.getByRole("button", { name: "Hacha" })).toBeFocused();
  await gm.keyboard.press("Enter");
  await expect(icons).toBeHidden();
  const header = shown(gm).locator("header");
  await expect(header.locator('[data-page-icon="hacha"]')).toBeVisible();
  // El dibujo compartido existe y trae esa clave
  const href = await header.locator('[data-page-icon="hacha"] use').getAttribute("href");
  const sprite = await gm.request.get(href!.split("#")[0]!);
  expect(sprite.headers()["cache-control"]).toContain("immutable");
  expect(await sprite.text()).toContain('id="hacha"');
  // El mismo dibujo en la lista de páginas
  await expect(
    gm
      .getByRole("navigation", { name: "Páginas" })
      .getByRole("link", { name: title })
      .locator('[data-page-icon="hacha"]'),
  ).toBeVisible();
  // El emoji sigue estando, detrás de «Más»
  await openPageMenu(gm, "Cambiar el ícono");
  await expect(icons.getByRole("button", { name: "Hacha" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await icons.getByText("Más: usar un emoji").click();
  await icons.getByLabel("Emoji", { exact: true }).fill("★");
  await icons.getByRole("button", { name: "Poner emoji" }).click();
  await expect(shown(gm).getByRole("button", { name: "Cambiar el ícono" })).toHaveText("★");
  await openPageMenu(gm, "Cambiar el ícono");
  await icons.getByRole("button", { name: "Hacha" }).click();
  await expect(header.locator('[data-page-icon="hacha"]')).toBeVisible();
  await openPageMenu(gm, "Imagen de la página");
  const image = gm.getByRole("dialog", { name: "Imagen de la página" });
  await image.locator('input[type="file"]').setInputFiles(mapFile());
  await expect(image.getByText("Cambiar imagen")).toBeVisible();
  await gm.keyboard.press("Escape");

  // Renombrar en el cajón: al guardar sigue abierto, con el título nuevo
  const drawer = await openGmTools(gm, "Renombrar");
  await drawer.getByRole("textbox", { name: "Renombrar" }).fill(`${title} viejo`);
  await drawer.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(shown(gm).getByRole("heading", { name: `${title} viejo`, level: 1 })).toBeVisible();
  await expect(drawer).toHaveAccessibleName(`Página · ${title} viejo`);
  // Tocar la página no lo cierra; Escape sí, y el foco vuelve a su botón
  await shown(gm).getByRole("heading", { level: 1 }).click();
  await expect(drawer).toBeVisible();
  await drawer.locator("summary").first().focus();
  await gm.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(tools(gm)).toBeFocused();

  // Cerrado al volver a la página, aunque se haya dejado abierto
  await openGmTools(gm, "Ámbito");
  await expect(drawer.getByLabel(/Ámbito/)).toBeVisible();
  await gm.goto("/w/eldoria");
  await gm.goBack();
  await expect(tools(gm)).toBeVisible();
  await expect(tools(gm)).toHaveAttribute("aria-expanded", "false");

  // Oculta: Ana no la abre, ni con el enlace
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(link);
  await expect(ana.getByText(title)).toHaveCount(0);

  // Revelada: la ve, con su ícono y sin ningún control
  await revealToCurrent(gm);
  await expect(visibility(gm)).toHaveText("Revelada a algunos");
  await ana.goto(link);
  await expect(shown(ana).getByRole("heading", { level: 1 })).toHaveText(`${title} viejo`);
  await expect(shown(ana).locator('header [data-page-icon="hacha"]')).toBeVisible();
  await expectNoControls(ana);

  // El GM con «Ver como…» tampoco los tiene
  await openContext(gm, "viewAs");
  const viewAs = gm.getByLabel("Ver como", { exact: true }).filter({ visible: true });
  const lyra = await viewAs
    .locator("option", { hasText: "Lyra · Los Lobos" })
    .getAttribute("value");
  await viewAs.selectOption(lyra as string);
  await expect(gm.getByText("Estás viendo la wiki como").first()).toBeVisible();
  await expect(shown(gm).getByRole("heading", { level: 1 })).toHaveText(`${title} viejo`);
  await expectNoControls(gm);
});
