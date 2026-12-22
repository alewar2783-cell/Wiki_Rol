import { devices, expect, type Page, test } from "@playwright/test";
import { person, signIn } from "./helpers";

// La Música del GM de punta a punta: escenas, mezcla, música libre, archivos propios, y que siga sonando al navegar.
// Los temas de afuera se contestan acá con un silencio: la prueba no depende de internet.
test.setTimeout(120_000);
test.use({ actionTimeout: 15_000 });
const URL = "/w/eldoria/musica";

/** Un segundo de silencio en WAV. */
const silence = () => {
  const wav = Buffer.alloc(44 + 8000, 128);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + 8000, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(8000, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(8000, 40);
  return wav;
};
const outside = async (page: Page) => {
  const asked: string[] = [];
  await page.route("https://incompetech.com/**", (route) => {
    asked.push(route.request().url());
    return route.fulfill({ contentType: "audio/wav", body: silence() });
  });
  return asked;
};
const bar = (page: Page) => page.getByRole("region", { name: "Música de la partida" });
const scene = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^${name}`) }).filter({ visible: true });
const noOverflow = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);

test("escenas, mezcla y biblioteca, y la música sigue al cambiar de pantalla", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  const asked = await outside(page);
  await signIn(page, "gm@wiki.local");
  await page.goto(URL);

  // Una escena que ya viene
  await scene(page, "Taberna de noche").click();
  await expect(bar(page)).toContainText("Taberna de noche");
  await expect(page.getByLabel("Volumen de Lluvia")).toHaveValue("25");
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);

  // Música libre: se busca en español, se suma y muestra su crédito
  await page.getByRole("button", { name: "Música libre" }).click();
  await page.getByRole("searchbox").fill("britons");
  await page.getByRole("button", { name: /The Britons/ }).click();
  await expect(page.getByLabel("Volumen de The Britons")).toBeVisible();
  await expect(page.getByRole("link", { name: /Kevin MacLeod/ }).first()).toBeVisible();
  await expect.poll(() => asked[0]).toContain("/The%20Britons.mp3");

  // Un archivo propio, que se lee en el navegador
  await page.getByRole("button", { name: "Mi música" }).click();
  await page.locator('input[type="file"][accept="audio/*"]').setInputFiles([
    { name: "Tema inventado.wav", mimeType: "audio/wav", buffer: silence() },
    { name: "notas.txt", mimeType: "text/plain", buffer: Buffer.from("no es música") },
  ]);
  await expect(page.getByRole("status").getByText(/^1 canción de/)).toBeVisible();
  await page.getByRole("button", { name: "Tema inventado" }).click();
  await expect(page.getByLabel("Volumen de Tema inventado")).toBeVisible();
  await expect(page.getByText("No se pudo reproducir")).toHaveCount(0);

  // Se guarda como escena nueva y sigue ahí al recargar
  await page.getByRole("button", { name: "Escena nueva con esto" }).click();
  await page.getByLabel("Nombre de la escena").fill("Mercado inventado");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(bar(page)).toContainText("Mercado inventado");
  await page.keyboard.press("1"); // un efecto por teclado

  // Cambiar de pantalla no la corta, y desde la barra se vuelve
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));
  await page.getByText("Inicio del mundo", { exact: true }).filter({ visible: true }).click();
  await expect(page).not.toHaveURL(/musica/);
  await expect(bar(page)).toContainText("Mercado inventado");
  await bar(page).getByRole("button", { name: "Pausar la música" }).click();
  await expect(bar(page)).toContainText("En pausa");
  await bar(page).getByRole("link").click();
  await expect(page).toHaveURL(/musica/);
  expect(await page.evaluate(() => "sameDocument" in window)).toBe(true);

  await page.reload();
  await expect(bar(page)).toHaveCount(0);
  await scene(page, "Mercado inventado").click();
  await expect(page.getByText(/^Falta una canción de esta escena/)).toBeVisible();
  await page.getByRole("button", { name: "Borrar la escena «Mercado inventado»" }).click();
  await page.getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(scene(page, "Mercado inventado")).toHaveCount(0);
  await bar(page).getByRole("button", { name: "Apagar la música" }).click();
  await expect(bar(page)).toHaveCount(0);
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test("en el celular va por pestañas y todo entra", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await context.newPage();
  await signIn(page, "gm@wiki.local");
  await page.goto(URL);
  await scene(page, "Emboscada").click();
  await expect(bar(page)).toContainText("Emboscada");
  await noOverflow(page);
  // Se puede apagar: nada tapa el botón
  await bar(page).getByRole("button", { name: "Apagar la música" }).click();
  await expect(bar(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Efectos", exact: true }).click();
  await page.getByRole("button", { name: "Trueno" }).click();
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  await page.getByRole("button", { name: "Música libre" }).click();
  await expect(page.getByRole("button", { name: "Taberna", exact: true })).toBeVisible();
  await noOverflow(page);
  await context.close();
});

test("para una jugadora la Música no existe", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria");
  await expect(ana.locator('a[href$="/musica"]')).toHaveCount(0);
  await ana.goto(URL);
  await expect(ana.getByText("Suena ahora")).toHaveCount(0);
  await expect(ana.getByRole("button", { name: /^Taberna de noche/ })).toHaveCount(0);
  await ana.context().close();
});
