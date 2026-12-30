import { expect, test } from "@playwright/test";
import { person } from "./helpers";

// El cofre: el GM lo abre, escribe lo que tiró el jugador y ve qué sale. Un jugador no se entera de que existe.
const URL = "/w/eldoria/cofre";

test("el GM abre un cofre y cambia un resultado a mano", async ({ browser }) => {
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria/herramientas");
  const main = gm.locator('section[data-panel="0"]');
  await main.getByRole("link", { name: /^Cofre/ }).click();
  await gm.waitForURL(`**${URL}`);
  await gm.waitForLoadState("networkidle");

  await main.getByRole("button", { name: "Abrir cofre" }).click();
  await expect(main.getByText("Falta la tirada de suerte del jugador.")).toBeVisible();
  const value = main.getByLabel("Valor del cofre, DM: tirada del 1 al 20");
  const luck = main.getByLabel("Suerte, Jugador: tirada del 1 al 20");
  await value.fill("20");
  await luck.fill("21");
  await luck.press("Enter");
  await expect(main.getByText("Va del 1 al 20.")).toBeVisible();
  await luck.fill("20");
  await luck.press("Enter");
  await expect(main.getByText("5 cosas")).toBeVisible();

  const weapon = main.getByRole("region", { name: "Arma", exact: true });
  await weapon.getByLabel("Resultado de Calidad").selectOption("Mítico");
  await weapon.getByLabel("Resultado de Especial").selectOption("Sí");
  const die = async (number: number, roll: string) => {
    const box = weapon.getByLabel(`Poli, dado ${number}, DM: tirada del 1 al 20`);
    await box.fill(roll);
    await box.press("Enter");
  };
  await die(1, "20");
  await die(2, "6");
  await die(3, "17");
  await expect(weapon.getByText(/Posible Poli-Arma/)).toBeVisible();
  await expect(
    weapon.getByText("El tercer dado pasa con 20. Entre 15 y 19 se repite."),
  ).toBeVisible();
  await die(3, "20");
  await expect(weapon.getByText(/¡Poli-Arma!/)).toBeVisible();

  // La suerte a restar se calcula sola y se puede cambiar
  const spent = main.getByRole("region", { name: "Suerte a restar" });
  await spent.getByLabel("Suerte a restar").fill("3");
  await expect(spent.getByText("Suerte: 0 → -3")).toBeVisible();
  await spent.getByRole("button", { name: /^Volver a lo calculado/ }).click();
  await expect(spent.getByText("Suerte: 0 → -3")).toHaveCount(0);

  await main.getByLabel("Tirar también por el jugador").check();
  await main.getByRole("button", { name: "Abrir cofre" }).click();
  await expect(main.getByText(/^(1 cosa|[2-5] cosas)$/)).toBeVisible();

  // En el celular entra a lo ancho
  await gm.setViewportSize({ width: 375, height: 812 });
  const extra = () => document.documentElement.scrollWidth - window.innerWidth;
  expect(await gm.evaluate(extra)).toBeLessThanOrEqual(0);
});

test("un jugador no ve el cofre en ningún lado", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria/herramientas");
  await ana.waitForLoadState("networkidle");
  await expect(ana.locator('a[href$="/cofre"]')).toHaveCount(0);
  await ana.goto(URL);
  await expect(ana.getByRole("button", { name: "Abrir cofre" })).toHaveCount(0);
});
