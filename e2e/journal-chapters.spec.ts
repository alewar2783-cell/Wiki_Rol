import { expect, type Page, test } from "@playwright/test";
import { playAs, signIn } from "./helpers";

// El diario por capítulos y por día: las vistas y mover un día de una sección suelta a un capítulo.

const shown = (page: Page) => page.locator("article").filter({ visible: true });

test("Ana agrupa sus días en capítulos", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, "ana@wiki.local");
  await page.goto("/w/eldoria");
  await playAs(page, "Lyra · Los Lobos");
  await page.goto("/w/eldoria/diario");
  const open = page.getByRole("button", { name: "Abrir mi diario" });
  const journal = page.getByRole("heading", { name: "Diario de Lyra · Los Lobos", level: 1 });
  await expect(open.or(journal)).toBeVisible();
  await page.waitForLoadState("networkidle");
  if (await open.isVisible()) await open.click();
  await expect(journal).toBeVisible({ timeout: 15_000 });
  const folder = new URL(page.url()).pathname;

  // (nombres y números únicos: en la base local quedan los de otras ejecuciones)
  const run = Date.now().toString(36);
  const number = Date.now() % 1_000_000;
  const chapter = `Capítulo de prueba ${run}`;

  // Un capítulo nuevo, con un día dentro
  await page.getByRole("button", { name: "+ Nuevo capítulo" }).click();
  const newChapter = page.getByRole("form", { name: "Nuevo capítulo" });
  await newChapter.getByRole("textbox").fill(chapter);
  await newChapter.getByRole("button", { name: "Crear" }).click();
  await expect(newChapter).toHaveCount(0);
  await page.getByRole("button", { name: "Por capítulo" }).click();
  await shown(page).getByRole("button", { name: "+ Nuevo día" }).last().click();
  const newDay = page.getByRole("form", { name: "Nuevo día" });
  await newDay.getByRole("textbox").fill(`Día ${number}`);
  await newDay.getByRole("button", { name: "Crear" }).click();
  await expect(shown(page).getByText("Escribes aquí. Se guarda solo.")).toBeVisible();

  // Una sección suelta que es un día
  await page.goto(folder);
  await page.getByRole("button", { name: "+ Nueva sección" }).click();
  const form = page.getByRole("form", { name: "Nueva sección" });
  await form.getByRole("textbox").fill(`Día ${number + 1}`);
  await form.getByRole("button", { name: "Crear" }).click();
  await expect(shown(page).getByText("Escribes aquí. Se guarda solo.")).toBeVisible();
  await page.locator("[contenteditable=true]:visible").first().click();
  await page.keyboard.type(`Cruzamos el puente ${run}.`);
  await expect(
    page.getByText("Autoguardado", { exact: true }).filter({ visible: true }).first(),
  ).toBeVisible();

  // Por día: los dos, en orden, plegados
  await page.goto(folder);
  await page.getByRole("button", { name: "Por día" }).click();
  const loose = shown(page).getByRole("button", { name: `Día ${number + 1}`, exact: true });
  await expect(loose).toBeVisible();
  await expect(shown(page).getByText(`Cruzamos el puente ${run}.`)).toBeHidden();
  await loose.click();
  await expect(shown(page).getByText(`Cruzamos el puente ${run}.`).last()).toBeVisible();

  // Moverlo al capítulo
  await shown(page).getByRole("button", { name: "Mover a un capítulo…" }).last().click();
  const move = page.getByRole("group", { name: "Mover a un capítulo…" });
  await move.getByRole("combobox").selectOption({ label: chapter });
  await move.getByRole("button", { name: "Mover", exact: true }).click();
  await expect(move).toHaveCount(0);
  // (la página se rehace con el día en su lugar nuevo; buscar antes perdería lo escrito)
  await page.waitForURL(/[?&]n=\d+/);

  await page.getByRole("button", { name: "Por capítulo" }).click();
  await page.getByRole("button", { name: "Expandir todo" }).click();
  await expect(shown(page).getByRole("button", { name: chapter })).toBeVisible();
  await expect(shown(page).getByText(`Cruzamos el puente ${run}.`).last()).toBeVisible();

  // Buscar encuentra dentro de los días
  await page.getByRole("searchbox").fill(`puente ${run}`);
  await expect(shown(page).getByText(`Cruzamos el puente ${run}.`).last()).toBeVisible();
  await expect(shown(page).getByRole("button", { name: `Día ${number}`, exact: true })).toHaveCount(
    0,
  );
});
