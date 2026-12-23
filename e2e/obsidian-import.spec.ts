import { expect, test } from "@playwright/test";
import { strToU8, zipSync } from "fflate";
import { person, playAsLyra, sheetHref } from "./helpers";

// Una carpeta de Obsidian (inventada) en la pantalla de importar. Va en su propio archivo para no depender
// del orden de las pruebas de importar la ficha.
async function lyraSheet(ana: import("@playwright/test").Page): Promise<string> {
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto("/w/eldoria");
  const href = await sheetHref(ana, "Lyra");
  expect(href).toMatch(/\/w\/eldoria\/fichas\//);
  return href as string;
}

// Una carpeta de Obsidian (inventada) comprimida: la misma pantalla la reconoce, trae las notas colgadas de la ficha
// (sin pasar por el diario, con tablas reales), pasa el objeto al inventario y todo se puede deshacer.
test("Ana trae una carpeta de Obsidian desde la misma pantalla y la deshace", async ({
  browser,
}) => {
  const ana = await person(browser, "ana@wiki.local");
  const href = await lyraSheet(ana);
  await ana.goto(`${href}/importar`);

  const zip = zipSync({
    "Boveda/Mapa.md": strToU8(
      "---\ntipo: lugar\n---\nEl camino lleva a [[Torre|la torre vieja]].\n\n- [x] salir\n- [ ] llegar\n\n| Tramo | Dias |\n| - | - |\n| Puente | 2 |\n",
    ),
    "Boveda/Torre.md": strToU8("---\ntipo: lugar\n---\nUna torre vieja. Vuelve a [[Mapa]]."),
    "Boveda/Objetos/Cuerda magica.md": strToU8(
      "---\nCantidad: 2\nEquipado: false\nRareza: Raro\nTipo:\n  - Herramienta\n---\nUna cuerda larga.",
    ),
  });
  // Si el archivo llega antes de que la pantalla termine de cargar, se ignora: se vuelve a poner hasta que lo lea
  await expect(async () => {
    await ana
      .locator('input[type="file"]')
      .first()
      .setInputFiles({
        name: "boveda.zip",
        mimeType: "application/zip",
        buffer: Buffer.from(zip),
      });
    await expect(ana.getByText("Esto es una carpeta de Obsidian.")).toBeVisible({ timeout: 4000 });
  }).toPass({ timeout: 40_000 });
  await expect(ana.getByText("Se van a traer 2 páginas y 0 fotos.")).toBeVisible();
  await expect(ana.getByText(/1 nota es un objeto y se pasa a tu inventario/)).toBeVisible();
  await ana.getByRole("button", { name: "Traer todo" }).click();
  await expect(
    ana.getByText("Listo: 2 páginas traídas, colgadas de la ficha.", { exact: false }),
  ).toBeVisible({
    timeout: 30_000,
  });
  await expect(ana.getByText("1 objeto pasado a tu inventario.")).toBeVisible();

  // La carpeta cuelga de la ficha (no del diario) y la tabla es una tabla real. Se mira en otra pestaña:
  // al salir de la pantalla de importar se pierde el botón de quitar lo que se acaba de pasar
  const folder = await ana
    .getByRole("link", { name: "Abrir la carpeta" })
    .first()
    .getAttribute("href");
  const notes = await ana.context().newPage();
  await notes.goto(folder as string);
  await expect(notes.getByRole("navigation", { name: "Ruta" })).toContainText("Ficha de");
  await expect(notes.getByRole("navigation", { name: "Ruta" })).not.toContainText("Diario");
  await notes.getByRole("main").getByRole("link", { name: /^Mapa/ }).first().click();
  // [[Torre|la torre vieja]]: se lee el alias y lleva a la página
  const alias = notes.getByRole("main").getByRole("link", { name: "la torre vieja" });
  await expect(alias).toHaveAttribute("title", "Torre");
  await expect(alias).toHaveAttribute("href", /\/p\/[0-9a-f]{8}$/);
  await notes.close();

  // Se quita el objeto y se deshace la mudanza de las páginas
  await ana
    .getByRole("button", { name: "Quitar los objetos, habilidades y tableros que acabo de pasar" })
    .click();
  await expect(ana.getByText("Objetos, habilidades y tableros quitados.")).toBeVisible();
  await ana.getByRole("button", { name: "Deshacer esta mudanza" }).first().click();
  await expect(ana.getByText(/^Deshecho:/)).toBeVisible({ timeout: 30_000 });
});
