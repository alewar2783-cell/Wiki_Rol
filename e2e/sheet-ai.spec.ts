import { expect, test } from "@playwright/test";
import { person, playAsLyra } from "./helpers";

// «Trabajar con mi IA» (PR 1 de la ficha con tu IA): Ana baja el archivo de su ficha y lo oculto no
// está. El seed esconde en Lyra el campo «Corrupción CANARIO-…», que una fórmula visible nombra.
test("Ana descarga su ficha y no lleva nada oculto; el GM no ve el panel", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto("/w/eldoria");
  const href = await ana
    .getByRole("link", { name: "Ficha", exact: true })
    .first()
    .getAttribute("href");
  expect(href).toMatch(/\/w\/eldoria\/fichas\//);
  await ana.goto(href as string);

  const panel = ana.getByRole("region", { name: "Trabajar con mi IA" });
  await expect(panel).toBeVisible();
  const [download] = await Promise.all([
    ana.waitForEvent("download"),
    panel.getByRole("button", { name: "Descargar" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("ficha-wikirol.json");
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");

  const file = JSON.parse(text) as { formato: string; molde: { clave: string }[] };
  expect(file.formato).toBe("wikirol-ficha/1");
  expect(file.molde.map((entry) => entry.clave)).toContain("fuerza");
  // Lo oculto, ni su clave ni su nombre; la fórmula que lo nombra tampoco viaja
  for (const secret of [
    "CANARIO",
    "corrupcion",
    "Corrupción",
    "@corrupcion",
    "formula",
    "maldito",
  ]) {
    expect(text, secret).not.toContain(secret);
  }

  const gm = await person(browser, "gm@wiki.local");
  await gm.goto(href as string);
  await expect(gm.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await expect(gm.getByRole("region", { name: "Trabajar con mi IA" })).toHaveCount(0);
});
