import { expect, test } from "@playwright/test";
import { person } from "./helpers";

// Quién puede crear mundos: el administrador habilita a alguien por su email, esa persona puede, y al quitarla ya no.
test("solo crea mundos quien el administrador habilita", async ({ browser }) => {
  test.setTimeout(120_000);
  const gm = await person(browser, "gm@wiki.local");
  const outsider = await person(browser, "intruso@wiki.local");
  const newWorld = outsider.getByRole("link", { name: "Nuevo mundo" });

  await outsider.goto("/panel");
  await expect(outsider.getByRole("button", { name: "Unirme con un enlace" })).toBeVisible();
  await expect(newWorld).toHaveCount(0);
  await expect(outsider.getByText("Quién puede crear mundos")).toHaveCount(0);
  await outsider.goto("/mundos/nuevo");
  await expect(outsider.getByText(/no está habilitada para crear mundos/)).toBeVisible();
  await expect(outsider.getByLabel("Nombre del mundo")).toHaveCount(0);

  await gm.goto("/panel");
  await expect(gm.getByRole("link", { name: "Nuevo mundo" })).toBeVisible();
  await gm.getByText("Quién puede crear mundos").click();
  await gm.getByLabel("Email de Google de la persona").fill("Intruso@wiki.local");
  await gm.getByRole("button", { name: "Habilitar" }).click();
  await expect(gm.getByText("intruso@wiki.local", { exact: true })).toBeVisible();

  await outsider.goto("/panel");
  await expect(newWorld).toBeVisible();

  gm.once("dialog", (dialog) => dialog.accept());
  await gm.getByRole("button", { name: "Quitar a intruso@wiki.local" }).click();
  await expect(gm.getByText("intruso@wiki.local", { exact: true })).toHaveCount(0);
  await outsider.goto("/panel");
  await expect(outsider.getByRole("button", { name: "Unirme con un enlace" })).toBeVisible();
  await expect(newWorld).toHaveCount(0);
});
