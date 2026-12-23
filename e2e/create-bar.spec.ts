import { expect, type Page, test } from "@playwright/test";
import { person } from "./helpers";

// La barra de abajo de la lista: cada botón abre un mini menú y crea sin pasar por otra pantalla. Solo la tiene el GM.
const stamp = Date.now();
const bar = (page: Page) => page.getByRole("toolbar", { name: "Crear", exact: true });
const openMenu = async (page: Page, name: string) => {
  await bar(page).getByRole("button", { name, exact: true }).click();
  const menu = page.getByRole("dialog", { name, exact: true });
  await expect(menu).toBeVisible();
  return menu;
};

test("el GM crea una tarjeta, un lienzo y un árbol desde la barra; un jugador no la tiene", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria/tableros");

  // Tarjeta: se busca el tipo, y sin plantilla con ese nombre lo dice
  let menu = await openMenu(gm, "Tarjeta");
  await menu.getByLabel("Buscar tipos").fill("faccion");
  await menu.getByRole("button", { name: "Facción" }).click();
  await expect(menu.getByText("no tiene una plantilla «Facción»")).toBeVisible();
  await menu.getByLabel("Título").fill(`Gremio ${stamp}`);
  await menu.getByRole("button", { name: "Crear", exact: true }).click();
  await gm.waitForURL(/\/p\//);
  await expect(gm.getByRole("heading", { level: 1, name: `Gremio ${stamp}` })).toBeVisible();
  await expect(menu).toBeHidden();

  // Escape lo cierra y devuelve el foco al botón
  menu = await openMenu(gm, "Mapa");
  await gm.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(bar(gm).getByRole("button", { name: "Mapa", exact: true })).toBeFocused();

  menu = await openMenu(gm, "Lienzo");
  await menu.getByLabel("Nombre del lienzo").fill(`Pistas ${stamp}`);
  await menu.getByRole("button", { name: "Crear", exact: true }).click();
  await gm.waitForURL(/\/tableros\/[0-9a-f-]{36}$/);
  await expect(gm.getByRole("heading", { level: 1, name: `Pistas ${stamp}` })).toBeVisible();

  // Árbol: la plantilla elegida cambia la vista previa
  const before = gm.url();
  menu = await openMenu(gm, "Árbol de relaciones");
  await menu.getByRole("button", { name: /^Corte real/ }).click();
  await expect(menu.getByRole("img", { name: "Vista previa: Corte real" })).toBeVisible();
  await menu.getByLabel("Nombre del árbol").fill(`Corona ${stamp}`);
  await menu.getByRole("button", { name: "Crear", exact: true }).click();
  await gm.waitForURL((url) => url.href !== before);
  await expect(gm.getByRole("heading", { level: 1, name: `Corona ${stamp}` })).toBeVisible();

  // Línea de tiempo: con calendario pide el nombre; sin ninguno, manda a crearlo
  menu = await openMenu(gm, "Línea de tiempo");
  await expect(
    menu.getByLabel("Nombre de la línea").or(menu.getByRole("link", { name: /calendario/ })),
  ).toBeVisible();

  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria/tableros");
  await expect(ana.getByRole("heading", { name: "Lienzos", exact: true })).toBeVisible();
  await expect(bar(ana)).toHaveCount(0);
  await ana.context().close();
  await gm.context().close();
});
