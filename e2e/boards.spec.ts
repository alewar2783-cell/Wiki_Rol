import { expect, test } from "@playwright/test";
import { person, watchLeaks } from "./helpers";

// Tableros (lienzo y árbol) de punta a punta: el GM crea uno y le pone una nota; un jugador no se
// entera de que existe (ni en la lista, ni por la dirección, ni en ninguna respuesta).
const GM = "gm@wiki.local";
const ANA = "ana@wiki.local";
const NAME = `Intriga CANARIO-tablero-${Date.now()}`;

test("el GM crea un tablero y su nota queda guardada; un jugador no lo ve", async ({ browser }) => {
  const gm = await person(browser, GM);
  await gm.goto("/w/eldoria/tableros");
  await gm.getByRole("button", { name: "Nuevo", exact: true }).click();
  await gm.getByLabel("Nombre", { exact: true }).fill(NAME);
  await gm.getByRole("button", { name: "Crear", exact: true }).click();
  await gm.waitForURL(/\/tableros\/[0-9a-f-]{36}$/);
  const boardUrl = gm.url();
  await expect(gm.getByRole("heading", { name: NAME })).toBeVisible();

  await gm.getByRole("button", { name: "Nota", exact: true }).click();
  const note = gm.getByLabel("Texto de la nota");
  await expect(note).toBeVisible();
  await note.fill("CANARIO-nota del tablero");
  await note.blur();
  await gm.waitForTimeout(800); // el guardado va por detrás
  await gm.reload();
  await expect(gm.getByLabel("Texto de la nota")).toHaveValue("CANARIO-nota del tablero");

  // La pantalla entra en un celular sin desbordar
  await gm.setViewportSize({ width: 375, height: 800 });
  await gm.reload();
  const overflow = await gm.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  // Ana: ni en la lista ni por la dirección, y ninguna respuesta lleva el nombre
  const ana = await person(browser, ANA);
  const leaks = watchLeaks(ana, ["CANARIO-tablero", "CANARIO-nota"]);
  await ana.goto("/w/eldoria/tableros");
  await expect(ana.getByRole("heading", { name: "Lienzos", exact: true })).toBeVisible();
  await expect(ana.getByText("CANARIO-tablero")).toHaveCount(0);
  const res = await ana.goto(boardUrl);
  // Con la barra nueva la página empieza a enviarse antes de saber si existe: el estado puede ser 200,
  // pero lo que se ve es la página «no encontrada», sin nada del tablero.
  if (res?.status() !== 404) await expect(ana.getByText("404")).toBeVisible();
  expect(await leaks()).toEqual([]);
  await ana.context().close();
  await gm.context().close();
});
