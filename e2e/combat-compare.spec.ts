import { expect, test } from "@playwright/test";
import { person } from "./helpers";

// «Comparar» y «Guardadas»: el GM arma dos enemigos rápidos sin dados (no pueden atacar), guarda el armado, lo compara
// consigo mismo pocas veces y lo borra. Nada toca la base salvo el ajuste del mundo, que vuelve a «Ninguno».
test.setTimeout(180_000);

test("el GM guarda un armado, compara dos variantes y lo borra", async ({ browser }) => {
  const gm = await person(browser, "gm@wiki.local");
  const setSystem = async (value: "none" | "rolleandou") => {
    await gm.goto("/w/eldoria/ajustes?s=reglas");
    await gm.waitForLoadState("networkidle");
    const system = gm.getByLabel("Sistema de combate", { exact: true });
    await system.selectOption(value);
    const settings = gm
      .locator("div")
      .filter({ has: system })
      .filter({ has: gm.getByRole("button", { name: "Guardar", exact: true }) })
      .last();
    await settings.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(settings.getByText("Guardado", { exact: true })).toBeVisible();
  };

  await setSystem("rolleandou");
  try {
    await gm.goto("/w/eldoria/simulador");
    await gm.waitForLoadState("networkidle");
    const quick = gm.getByRole("group", { name: "Enemigo rápido" });
    for (const [side, name] of ["Uno", "Dos"].entries()) {
      await quick.nth(side).locator("summary").click();
      await quick.nth(side).getByLabel("Nombre", { exact: true }).fill(name);
      await quick.nth(side).getByLabel("HP", { exact: true }).fill("10");
      await quick.nth(side).getByRole("button", { name: "Agregar enemigo" }).click();
    }
    await gm.getByLabel("Nombre de la pelea").fill("Prueba e2e");
    await gm.getByRole("button", { name: "Guardar armado" }).click();
    await expect(gm.getByText("Guardada en «Guardadas».")).toBeVisible();

    await gm.getByRole("button", { name: "Comparar", exact: true }).click();
    await gm.getByRole("button", { name: "Usar el armado actual como A" }).click();
    await gm.getByLabel("Cargar una guardada en B").selectOption({ label: "Prueba e2e" });
    await gm.getByLabel("Semilla").fill("1234");
    await gm.getByRole("button", { name: "Comparar", exact: true }).last().click();
    await expect(gm.getByText("100 peleas de cada una · semilla 1234")).toBeVisible({
      timeout: 60_000,
    });

    // Sigue ahí después de recargar
    await gm.reload();
    await gm.waitForLoadState("networkidle");
    await gm.getByRole("button", { name: "Guardadas", exact: true }).click();
    await expect(gm.getByText("Se guardan solo en este navegador.")).toBeVisible();
    await gm.getByRole("button", { name: "Borrar Prueba e2e" }).click();
    await gm.getByRole("button", { name: "Confirmar: borrar Prueba e2e" }).click();
    await expect(gm.getByText("Todavía no hay peleas guardadas.")).toBeVisible();
  } finally {
    await setSystem("none");
    await gm.context().close();
  }
});
