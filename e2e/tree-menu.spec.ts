import { expect, test } from "@playwright/test";
import { openWikiList, person, tree } from "./helpers";

// Los tres puntos de cada página en la lista: el GM renombra, mueve y elimina sin abrirla. Un jugador no los tiene.
test("el GM renombra, mueve y elimina una página desde la lista sin irse de donde está", async ({
  browser,
}) => {
  const stamp = Date.now();
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria/tableros");
  await gm.getByRole("toolbar", { name: "Crear" }).getByRole("button", { name: "Tarjeta" }).click();
  const create = gm.getByRole("dialog", { name: "Tarjeta" });
  await create.getByRole("button", { name: "Crear sin tipo" }).click();
  await create.getByLabel("Título").fill(`Boceto ${stamp}`);
  await create.getByRole("button", { name: "Crear", exact: true }).click();
  await gm.waitForURL(/\/p\//);
  await gm.goto("/w/eldoria/tableros");
  await openWikiList(gm);
  // (tocar «Wiki» también lleva a su portada)
  await gm.waitForURL("**/w/eldoria/wiki");
  const here = new URL(gm.url()).pathname;

  const choose = async (title: string, option: string) => {
    await tree(gm).getByRole("link", { name: title }).hover();
    await tree(gm)
      .getByRole("button", { name: `Más opciones de ${title}` })
      .click();
    await tree(gm).getByRole("button", { name: option, exact: true }).click();
    return tree(gm).getByRole("group", { name: `Cambiar «${title}»` });
  };

  const renamed = `Crónica ${stamp}`;
  let edit = await choose(`Boceto ${stamp}`, "Renombrar");
  await edit.getByLabel("Renombrar").fill(renamed);
  await edit.getByRole("button", { name: "Guardar" }).click();
  await expect(edit).toBeHidden();
  await expect(tree(gm).getByRole("link", { name: renamed })).toBeVisible();

  edit = await choose(renamed, "Mover a");
  await edit.getByLabel("Mover a").selectOption({ label: "Lugares" });
  await edit.getByRole("button", { name: "Mover", exact: true }).click();
  await expect(edit).toBeHidden();
  await expect(
    tree(gm).getByRole("listitem").filter({ hasText: "Puerto Niebla" }).first(),
  ).toContainText(renamed);

  // Eliminar pide el nombre, y quien mira otra pantalla sigue ahí
  edit = await choose(renamed, "Mandar a la papelera");
  const confirm = edit.getByRole("button", { name: "Mandar a la papelera" });
  await expect(confirm).toBeDisabled();
  await edit.getByLabel("Nombre de la página").fill(renamed);
  await confirm.click();
  await expect(tree(gm).getByRole("link", { name: renamed })).toHaveCount(0);
  expect(new URL(gm.url()).pathname).toBe(here);

  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria/tableros");
  await openWikiList(ana);
  await tree(ana).getByRole("link", { name: "Puerto Niebla" }).hover();
  await tree(ana).getByRole("button", { name: "Más opciones de Puerto Niebla" }).click();
  await expect(tree(ana).getByRole("button", { name: "Copiar el enlace" })).toBeVisible();
  await expect(tree(ana).getByRole("button", { name: "Renombrar" })).toHaveCount(0);
  await expect(tree(ana).getByRole("button", { name: "Mandar a la papelera" })).toHaveCount(0);
  await ana.context().close();
  await gm.context().close();
});
