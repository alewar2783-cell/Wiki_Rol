import { expect, test } from "@playwright/test";
import { openPageMenu, person } from "./helpers";

// La portada de la Wiki: una tarjeta por carpeta de arriba. El GM crea, ordena, renombra y borra; las páginas de una
// sección borrada quedan sueltas y no cambia quién ve cada una.
test("el GM arma las secciones de la Wiki y borrar una no cambia quién ve sus páginas", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const stamp = Date.now();
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria/wiki");
  await expect(gm.getByRole("heading", { name: "Wiki de Eldoria", level: 1 })).toBeVisible();
  const main = gm.getByRole("main");
  const cards = main.getByRole("list", { name: "Secciones" });
  await main.getByRole("button", { name: "Editar secciones" }).click();

  const add = async (name: string) => {
    await main.getByRole("button", { name: "Nueva sección" }).click();
    await main.getByLabel("Nombre de la sección").fill(name);
    await main.getByRole("button", { name: "Crear", exact: true }).click();
    await expect(main.getByRole("toolbar", { name: `Editar «${name}»` })).toBeVisible();
  };
  const first = `Reinos ${stamp}`;
  const second = `Dioses ${stamp}`;
  await add(first);
  await add(second);

  // Ordenar: la última pasa adelante de la otra
  const names = () => cards.getByRole("listitem").allInnerTexts();
  const place = async (name: string) => (await names()).findIndex((text) => text.includes(name));
  await main.getByRole("button", { name: `Mover «${second}» antes` }).click();
  await expect.poll(async () => (await place(second)) < (await place(first))).toBe(true);

  const renamed = `Panteón ${stamp}`;
  await main.getByRole("button", { name: `Renombrar «${second}»` }).click();
  await main.getByLabel("Renombrar", { exact: true }).fill(renamed);
  await main.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(main.getByRole("toolbar", { name: `Editar «${renamed}»` })).toBeVisible();

  // Dos páginas en una sección oculta: una revelada y otra no
  await main.getByRole("button", { name: "Listo" }).click();
  const shown = `Templo ${stamp}`;
  const secret = `Culto ${stamp}`;
  for (const title of [shown, secret]) {
    await gm
      .getByRole("toolbar", { name: "Crear" })
      .getByRole("button", { name: "Tarjeta" })
      .click();
    const create = gm.getByRole("dialog", { name: "Tarjeta" });
    await create.getByRole("button", { name: "Crear sin tipo" }).click();
    await create.getByLabel("Título").fill(title);
    await create.getByRole("button", { name: "Crear", exact: true }).click();
    const page = main.getByRole("article").filter({ hasText: title });
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    if (title === shown) {
      await openPageMenu(gm, /^Visibilidad:/);
      const visibility = page.getByRole("dialog", { name: "¿Quién puede ver esta página?" });
      await visibility.getByLabel("Todos los jugadores del mundo").check();
      await visibility.getByRole("button", { name: "Guardar" }).click();
      await expect(page.getByRole("button", { name: /^Visibilidad:/ })).toHaveText(
        "Visible para todos",
      );
      await gm.keyboard.press("Escape");
    }
    await openPageMenu(gm, "Más ajustes");
    await page.getByRole("button", { name: "Mover a" }).click();
    await page.getByLabel("Mover a").selectOption({ label: renamed });
    await page.getByRole("button", { name: "Mover", exact: true }).click();
    await expect(page.getByLabel("Ruta").getByRole("link", { name: renamed })).toBeVisible();
  }

  await gm.goto("/w/eldoria/wiki");
  await expect(cards.getByRole("listitem").filter({ hasText: renamed })).toContainText("2 páginas");
  const ana = await person(browser, "ana@wiki.local");
  const anaSees = async () => {
    await ana.goto("/w/eldoria/wiki");
    await expect(ana.getByRole("heading", { name: "Wiki de Eldoria", level: 1 })).toBeVisible();
    return ana.content();
  };
  let html = await anaSees();
  expect(html).toContain(shown);
  expect(html).not.toContain(renamed);
  expect(html).not.toContain(secret);
  await expect(ana.getByRole("button", { name: "Editar secciones" })).toHaveCount(0);

  // Borrar la sección deja sus páginas sueltas, y cada una la ve quien ya la veía
  await main.getByRole("button", { name: "Editar secciones" }).click();
  for (const name of [renamed, first]) {
    await main.getByRole("button", { name: `Borrar la sección «${name}»` }).click();
    await main.getByRole("button", { name: "Borrar la sección", exact: true }).click();
    await expect(main.getByRole("toolbar", { name: `Editar «${name}»` })).toHaveCount(0);
  }
  await expect(
    main.getByRole("region", { name: "Sin sección" }).getByRole("link", { name: secret }),
  ).toBeVisible();
  html = await anaSees();
  expect(html).toContain(shown);
  expect(html).not.toContain(secret);

  await ana.context().close();
  await gm.context().close();
});
