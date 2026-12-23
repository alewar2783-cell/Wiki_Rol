import { expect, type Page, test } from "@playwright/test";
import { arrangeSheet, lobosSheetHref, person } from "./helpers";

// A6: un campo propio cambia de tipo avisando si algo no entra, se mueve a otro módulo, pasa a Notas y todo se deshace.
// Al final se borra (la base es compartida con las otras pruebas).

test.setTimeout(180_000);

const run = Date.now().toString(36);
const label = `Botín ${run}`;

async function open(page: Page, href: string) {
  await page.goto(href);
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await page.getByRole("tab", { name: "Estadísticas" }).click();
  await arrangeSheet(page);
}
const panel = (page: Page) => page.getByRole("tabpanel").filter({ visible: true });
const status = (page: Page, text: string | RegExp) =>
  page.getByRole("status").filter({ hasText: text });
/** Abre las opciones del campo, que se cierran cada vez que la ficha se vuelve a dibujar en otro lugar. */
async function tools(page: Page) {
  const summary = page.getByLabel(`Opciones de ${label}`, { exact: true });
  await expect(summary).toBeVisible();
  const details = page.locator("details").filter({ has: summary });
  if ((await details.getAttribute("open")) === null) await summary.click();
  return details;
}

test("un campo propio se convierte, se mueve, pasa a Notas y siempre vuelve", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  const lyra = await lobosSheetHref(gm, "Lyra");
  const ana = await person(browser, "ana@wiki.local");
  await open(ana, lyra);
  await panel(ana)
    .getByRole("button", { name: /^Agregar dato a / })
    .first()
    .click();
  await ana.getByPlaceholder("Nombre", { exact: true }).fill(label);
  await panel(ana).getByLabel("Tipo", { exact: true }).selectOption({ label: "Texto" });
  await ana.getByPlaceholder("Valor", { exact: true }).fill("12 de oro");
  await panel(ana).getByRole("button", { name: "Agregar", exact: true }).click();
  const value = ana.getByRole("textbox", { name: label, exact: true });
  await expect(value).toHaveValue("12 de oro");

  // El valor no entra: se avisa antes, y al deshacer vuelve el original
  await (await tools(ana)).getByLabel(`Cambiar el tipo de ${label}`).selectOption("number");
  const ask = ana.getByRole("dialog", { name: "Cambiar el tipo a Número" });
  await expect(ask).toContainText("12 de oro");
  await ask.getByRole("button", { name: "Cancelar" }).click();
  await expect(value).toHaveValue("12 de oro");
  await (await tools(ana)).getByLabel(`Cambiar el tipo de ${label}`).selectOption("number");
  await ask.getByRole("button", { name: "Cambiar igual" }).click();
  await expect(status(ana, "ahora es de tipo Número")).toBeVisible();
  await expect(value).toHaveValue("");
  await ana.getByRole("button", { name: "Deshacer", exact: true }).click();
  await expect(status(ana, "volvió a estar como antes")).toBeVisible();
  await expect(value).toHaveValue("12 de oro");

  // Se mueve en la ficha misma, y se deshace otro día desde la lista
  const target = (await tools(ana)).getByLabel(`Mover ${label} a otro módulo`);
  await target.selectOption({ index: 1 });
  await expect(status(ana, `«${label}» pasó a`)).toBeVisible();
  await open(ana, lyra);
  await ana.getByRole("button", { name: "Campos cambiados" }).click();
  const list = ana.getByRole("dialog", { name: "Campos cambiados" });
  await list.getByRole("button", { name: new RegExp(`^Deshacer: «${label}» se movió`) }).click();
  await expect(status(ana, "volvió a estar como antes")).toBeVisible();

  // Pasa a Notas y vuelve, sin recargar
  await (await tools(ana)).getByRole("button", { name: `Pasar ${label} a Notas` }).click();
  await ana
    .getByRole("dialog", { name: `Pasar «${label}» a Notas` })
    .getByRole("button", { name: "Pasar a Notas" })
    .click();
  await expect(status(ana, "pasó a Notas")).toBeVisible();
  await expect(value).toHaveCount(0);
  await ana.getByRole("tab", { name: "Notas" }).click();
  const notes = ana.locator("[data-sheet-pane=notas]");
  await expect(notes).toContainText(label);
  await expect(notes).toContainText("12 de oro");
  await ana.getByRole("button", { name: "Deshacer", exact: true }).click();
  await expect(notes).not.toContainText(label);
  await ana.getByRole("tab", { name: "Estadísticas" }).click();
  await expect(value).toHaveValue("12 de oro");

  // Oculto por el GM, pasa a Notas solo para el GM: a la jugadora no le llega nada
  await open(gm, lyra);
  await (await tools(gm)).getByRole("button", { name: `Ocultar ${label}` }).click();
  await expect(value).toHaveCount(0);
  await (await tools(gm)).getByRole("button", { name: `Pasar ${label} a Notas` }).click();
  await gm
    .getByRole("dialog", { name: `Pasar «${label}» a Notas` })
    .getByRole("button", { name: "Pasar a Notas" })
    .click();
  await expect(status(gm, "pasó a Notas")).toBeVisible();
  await gm.getByRole("tab", { name: "Notas" }).click();
  await expect(gm.locator("[data-sheet-pane=notas]")).toContainText(label);
  await open(ana, lyra);
  expect(await ana.content()).not.toContain(label);
  await ana.getByRole("button", { name: "Campos cambiados" }).click();
  await expect(list).toContainText("No hay cambios para deshacer.");

  await gm.getByRole("button", { name: "Deshacer", exact: true }).click();
  await expect(status(gm, "volvió a estar como antes")).toBeVisible();
  await gm.getByRole("tab", { name: "Estadísticas" }).click();
  await (await tools(gm)).getByRole("button", { name: `Quitar ${label}` }).click();
  await expect(gm.getByLabel(`Opciones de ${label}`, { exact: true })).toHaveCount(0);
  await gm.context().close();
  await ana.context().close();
});
