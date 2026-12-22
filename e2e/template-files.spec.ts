import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { signIn } from "./helpers";

// Exportar, importar y traer plantillas de ficha, de punta a punta y con la base de verdad. Quién puede y qué se limpia
// se prueba en los unitarios (src/lib/template-files y src/server/actions/template-files.test.ts).

const templateRow = (page: Page, name: string) =>
  page.getByRole("listitem", { name, exact: true }).filter({ visible: true });

test("una plantilla sale en un archivo, vuelve a entrar sin pisar a nadie y viaja entre mundos", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await signIn(page, "gm@wiki.local");

  // Un mundo nuevo ya trae las plantillas de fábrica (la dirección cambia en cada intento)
  const slug = `islas-de-vidrio-${info.retry}`;
  await page.goto("/mundos/nuevo");
  await page.getByLabel("Nombre del mundo").fill("Islas de Vidrio");
  await page.getByLabel("Dirección web").fill(slug);
  await page.getByRole("button", { name: "Crear mundo", exact: true }).click();
  await page.waitForURL(`**/w/${slug}**`);
  await page.goto(`/w/${slug}/ajustes?s=moldes`);
  await expect(templateRow(page, "Rolleandou")).toBeVisible();

  // Exportar
  await page.getByRole("button", { name: "Exportar", exact: true }).click();
  const exporting = page.getByRole("dialog", { name: "Exportar plantillas" });
  await exporting.getByRole("checkbox", { name: /^Rolleandou/ }).check();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    exporting.getByRole("button", { name: "Bajar archivo" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("plantillas.json");
  const text = await readFile(await download.path(), "utf8");
  expect(text).not.toContain(slug);
  expect(text).not.toContain("Islas de Vidrio");

  // Escape cierra esta ventana y no la de Ajustes
  await page.keyboard.press("Escape");
  await expect(exporting).toBeHidden();
  await expect(templateRow(page, "Rolleandou")).toBeVisible();

  // Importar el mismo archivo, con un dato desconocido y un efecto que este mundo no tiene
  const file = JSON.parse(text);
  file.templates[0].definition.modules
    .find((module: { key: string }) => module.key === "identidad")
    .fields.push({
      key: "empapado",
      label: "Empapado",
      kind: "status",
      asset_id: "x",
      config: { effects: [{ target: "fuerza", step: "marea", value: 1 }] },
    });
  await page.getByRole("button", { name: "Importar", exact: true }).click();
  const importing = page.getByRole("dialog", { name: "Importar plantillas" });
  await importing.getByLabel("Archivo de plantillas").setInputFiles({
    name: "plantillas.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await expect(importing.getByText("Rolleandou (2)", { exact: true })).toBeVisible();
  await expect(importing.getByText("Se quitaron datos desconocidos en: Empapado.")).toBeVisible();
  await expect(importing.getByText(/No van a funcionar los efectos de: Empapado\./)).toBeVisible();
  await importing.getByRole("button", { name: "Agregar 1 plantilla" }).click();
  await expect(importing.getByRole("status")).toHaveText("Se agregó: Rolleandou (2).");
  await importing.getByRole("button", { name: "Cerrar", exact: true }).last().click();
  await expect(templateRow(page, "Rolleandou (2)")).toBeVisible();
  await expect(templateRow(page, "Rolleandou")).toBeVisible();

  // Traer una mini-ficha del otro mundo
  await page.getByRole("button", { name: "Traer de otro mundo mío" }).click();
  const bringing = page.getByRole("dialog", { name: "Traer de otro mundo mío" });
  await bringing
    .getByRole("combobox", { name: "Mundo", exact: true })
    .selectOption({ value: "eldoria" });
  await bringing.getByRole("checkbox", { name: /^Compañero/ }).check();
  await bringing.getByRole("button", { name: "Ver qué entra" }).click();
  await bringing.getByRole("button", { name: "Agregar 1 plantilla" }).click();
  await expect(bringing.getByRole("status")).toHaveText("Se agregó: Compañero (2).");
  await bringing.getByRole("button", { name: "Cerrar", exact: true }).last().click();
  await expect(templateRow(page, "Compañero (2)")).toBeVisible();
});
