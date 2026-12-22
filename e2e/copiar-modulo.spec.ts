import { expect, test } from "@playwright/test";
import { person } from "./helpers";

// Copiar un módulo de una plantilla de personaje a una de mini-ficha, recién creadas. Todo inventado.
const run = Date.now().toString(36);
const origin = `Origen ${run}`;
const target = `Destino ${run}`;

test("el GM copia un módulo a otra plantilla, y se guarda recién con «Guardar plantilla»", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const gm = await person(browser, "gm@wiki.local");
  const row = (name: string) => gm.getByRole("listitem", { name, exact: true });
  const open = async (name: string) => {
    await gm.goto("/w/eldoria/ajustes?s=moldes");
    await gm.waitForLoadState("networkidle");
    await row(name)
      .getByRole("button", { name: `Editar ${name}` })
      .click();
  };
  await gm.goto("/w/eldoria/ajustes?s=moldes");
  await gm.waitForLoadState("networkidle");
  await gm.getByLabel("Nombre de la plantilla nueva", { exact: true }).fill(origin);
  await gm.getByRole("button", { name: "Crear plantilla", exact: true }).click();
  await expect(row(origin)).toBeVisible();
  await gm.getByLabel("Nombre de la plantilla de mini-ficha nueva", { exact: true }).fill(target);
  await gm.getByRole("button", { name: "Nueva plantilla de mini-ficha", exact: true }).click();
  await expect(row(target)).toBeVisible();

  // En el origen: un módulo con Vida, que la mini-ficha ya tiene, y un número que sale de ella
  await open(origin);
  await row(origin).getByRole("button", { name: "Agregar módulo", exact: true }).click();
  await row(origin).getByLabel("Nombre del módulo", { exact: true }).last().fill("Aguante");
  const aguante = (name: string) => row(name).getByRole("region", { name: "Módulo Aguante" });
  for (const field of ["Vida", "Coraza"]) {
    await aguante(origin).getByLabel("Campo nuevo en Aguante", { exact: true }).fill(field);
    await aguante(origin).getByRole("button", { name: "Agregar campo a Aguante" }).click();
  }
  await aguante(origin)
    .getByLabel("Fórmula de Coraza", { exact: true })
    .fill("@vida + @temple_raro");
  await row(origin).getByRole("button", { name: "Guardar plantilla" }).click();
  await expect(row(origin).getByText("Guardado. Las fichas no cambian")).toBeVisible();

  // En la mini-ficha: lo que no se puede llevar sale apagado y con su motivo
  const copy = async () => {
    await open(target);
    await row(target).getByRole("button", { name: "Copiar módulo de otra plantilla" }).click();
    await row(target).getByLabel("Plantilla de origen").selectOption({ label: origin });
    const modules = row(target).getByLabel("Módulo para copiar");
    await expect(modules.getByRole("option", { name: /^Identidad \(ya está/ })).toHaveAttribute(
      "disabled",
    );
    await modules.selectOption({ label: "Aguante" });
    await row(target).getByRole("button", { name: "Copiar", exact: true }).click();
    await expect(aguante(target)).toBeVisible();
  };
  await copy();
  await expect(row(target).getByText("Vida (vida → vida_2)")).toBeVisible();
  await expect(row(target).getByText(/temple_raro\. Agrégalos/)).toBeVisible();

  // Sin guardar no queda nada; guardando, sí, y con la fórmula apuntando a la clave nueva
  await open(target);
  await expect(row(target).getByRole("textbox", { name: /^Nombre de la plantilla/ })).toBeVisible();
  await expect(aguante(target)).toHaveCount(0);
  await copy();
  await row(target).getByRole("button", { name: "Guardar plantilla" }).click();
  await expect(
    row(target).getByText("Guardado. Solo cambia en las mini-fichas nuevas"),
  ).toBeVisible();
  await open(target);
  await expect(aguante(target).getByLabel("Fórmula de Coraza", { exact: true })).toHaveValue(
    "@vida_2 + @temple_raro",
  );
  await gm.setViewportSize({ width: 375, height: 812 });
  await row(target).getByRole("button", { name: "Copiar módulo de otra plantilla" }).click();
  await row(target).getByLabel("Plantilla de origen").selectOption({ label: origin });
  await row(target).getByLabel("Módulo para copiar").scrollIntoViewIfNeeded();
  await gm.screenshot({ path: test.info().outputPath("celular.png") });
});
