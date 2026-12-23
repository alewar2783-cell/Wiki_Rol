import { expect, test } from "@playwright/test";
import { lobosSheetHref, openBar, person } from "./helpers";

// A10: Pendientes en el Diario, historial de vida y maná, y notas secretas del GM. Que un jugador no se entere de las
// notas lo cuidan `canary.spec.ts` y `sheet_extras.test.sql`. Cada corrida usa nombres propios y borra lo suyo.
const run = Date.now().toString(36);

test.setTimeout(180_000);

test("pendientes, historial y notas secretas de una ficha", async ({ browser }) => {
  const gm = await person(browser, "gm@wiki.local");
  const lyra = await lobosSheetHref(gm, "Lyra");
  const ana = await person(browser, "ana@wiki.local");

  // Un pendiente: agregar, marcar, y sigue al recargar
  await ana.goto(lyra);
  await ana.waitForLoadState("networkidle");
  await ana.getByRole("tab", { name: "Diario", exact: true }).click();
  const text = `Buscar tinta ${run}`;
  await ana.getByRole("button", { name: "Agregar pendiente" }).click();
  await ana.getByLabel("Qué hay que hacer").fill(text);
  await ana.getByLabel("Grupo (opcional)").fill(`Viaje ${run}`);
  await ana.getByRole("button", { name: "Guardar", exact: true }).click();
  const todo = ana.getByRole("checkbox", { name: text });
  await todo.click();
  await expect(todo).toBeChecked();
  await ana.waitForLoadState("networkidle");
  await ana.reload();
  await expect(todo).toBeChecked();
  await ana.getByRole("button", { name: `Borrar «${text}»` }).click();
  await expect(todo).toHaveCount(0);

  // El historial: lo que la dueña acaba de cambiar
  await openBar(ana, "Vida");
  await ana.getByRole("button", { name: "Restar a Vida", exact: true }).click();
  await ana.waitForLoadState("networkidle");
  await ana.keyboard.press("Escape");
  const open = ana.getByRole("button", { name: "Historial de vida y maná" });
  const history = ana.getByRole("dialog", { name: "Historial de vida y maná" });
  await expect(async () => {
    if (!(await history.isVisible())) await open.click();
    await expect(history.getByText(/restó 1 de Vida/).first()).toBeVisible({ timeout: 3_000 });
  }).toPass();
  await ana.keyboard.press("Escape");
  await openBar(ana, "Vida");
  await ana.getByRole("button", { name: "Sumar a Vida", exact: true }).click();

  // Una nota secreta: el GM la escribe, la cambia y la borra
  await gm.goto(lyra);
  await gm.waitForLoadState("networkidle");
  await gm.getByRole("tab", { name: "Notas", exact: true }).click();
  const notes = gm.getByRole("region", { name: "Notas secretas" });
  await notes.getByRole("button", { name: "Agregar nota" }).click();
  await notes.getByLabel("Título (opcional)").fill(`Trato ${run}`);
  await notes.getByLabel("Nota", { exact: true }).fill("Le debe un favor al farero.");
  await notes.getByRole("button", { name: "Guardar" }).click();
  await expect(notes.getByRole("heading", { name: `Trato ${run}` })).toBeVisible();
  await notes.getByRole("button", { name: `Editar «Trato ${run}»` }).click();
  await notes.getByLabel("Nota", { exact: true }).fill("Le debe dos favores al farero.");
  await notes.getByRole("button", { name: "Guardar" }).click();
  await expect(notes.getByText("Le debe dos favores al farero.")).toBeVisible();
  gm.once("dialog", (dialog) => dialog.accept());
  await notes.getByRole("button", { name: `Borrar «Trato ${run}»` }).click();
  await expect(notes.getByRole("heading", { name: `Trato ${run}` })).toHaveCount(0);

  await gm.context().close();
  await ana.context().close();
});
