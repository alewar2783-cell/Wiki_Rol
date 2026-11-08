import { type Browser, expect, type Page, test } from "@playwright/test";

// El audio de la F8a de punta a punta, con los usuarios del seed: el GM sube y pone audios, Ana los escucha.
// Ojo: cada corrida deja páginas nuevas en la base local (el CI siempre empieza de una base limpia).
const PASSWORD = "wiki-local-1234"; // solo existe en la base local (supabase/seed.sql)

async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/panel");
}

async function person(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, email);
  return page;
}

const tree = (page: Page) => page.getByRole("navigation", { name: "Páginas" });
/** La página abierta. (Next guarda las anteriores ocultas en el HTML para volver rápido.) */
const shown = (page: Page) => page.locator("article").filter({ visible: true });

/** Un WAV de silencio (mono, 16 bits, 8 kHz): lo bastante real para que el navegador lo reproduzca. */
function silentWav(seconds: number): Buffer {
  const rate = 8000;
  const data = Buffer.alloc(rate * seconds * 2);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** El GM crea una página nueva con un bloque de audio (ya subido) y con ese título. Devuelve el título de la página. */
async function pageWithAudio(gm: Page, audioTitle: string, seconds = 3): Promise<string> {
  const title = `Audio ${Date.now()}`;
  await tree(gm).getByRole("button", { name: "Nueva página" }).click();
  await tree(gm).getByLabel("Título").fill(title);
  await tree(gm).getByRole("button", { name: "Crear" }).click();
  await expect(gm.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  await shown(gm).locator("[contenteditable=true]").first().click();
  await gm.keyboard.type("/audio");
  await gm.getByRole("listbox", { name: "Bloques" }).getByRole("option", { name: "Audio" }).click();
  await shown(gm)
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name: "tema.wav", mimeType: "audio/wav", buffer: silentWav(seconds) });
  await expect(shown(gm).getByRole("button", { name: "Reproducir" })).toBeVisible();
  await shown(gm).getByLabel("Título del audio (opcional)").fill(audioTitle);
  await expect(shown(gm).getByText("Autoguardado", { exact: true })).toBeVisible();
  return title;
}

test("Audio: el GM sube un WAV, lo reproduce y al cambiar de página aparece el mini-reproductor", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria");
  const pageTitle = await pageWithAudio(gm, "Música de la taberna");

  await shown(gm).getByRole("button", { name: "Reproducir" }).click();
  // los controles del bloque se conectan al reproductor global
  await expect(shown(gm).getByLabel("Progreso")).toBeVisible();
  await expect(gm.getByRole("complementary", { name: "Reproductor" })).toHaveCount(0);

  // cambiar de página SIN recargar: el audio sigue y aparece el mini-reproductor
  await tree(gm).getByRole("link", { name: "Capitana Vesna" }).first().click();
  const mini = gm.getByRole("complementary", { name: "Reproductor" });
  await expect(mini).toBeVisible();
  await expect(mini.getByText("Música de la taberna")).toBeVisible();
  await expect(mini.getByRole("button", { name: "Pausa" })).toBeVisible();
  expect(await gm.evaluate(() => document.querySelector("audio")?.paused)).toBe(false);

  await mini.getByRole("button", { name: "Pausa" }).click();
  expect(await gm.evaluate(() => document.querySelector("audio")?.paused)).toBe(true);

  // «Volver al origen» regresa a la página del bloque y el mini se esconde
  await mini.getByRole("link", { name: "Volver al origen" }).click();
  await expect(gm.getByRole("heading", { name: pageTitle, level: 1 })).toBeVisible();
  await expect(mini).toHaveCount(0);

  // cerrar el mini
  await tree(gm).getByRole("link", { name: "Capitana Vesna" }).first().click();
  await expect(mini).toBeVisible();
  await mini.getByRole("button", { name: "Cerrar reproductor" }).click();
  await expect(mini).toHaveCount(0);
});

test("Audio: el service worker guarda el audio una vez y, sin permiso, no lo entrega ni lo conserva", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  // Descargas REALES de Storage. (Los pedidos de «¿hay permiso?» con redirect: manual no descargan nada: solo se
  // cuentan los que terminaron.)
  const downloads: string[] = [];
  gm.context().on("requestfinished", (request) => {
    if (request.url().includes("/storage/v1/object/sign/")) downloads.push(request.url());
  });
  await gm.goto("/w/eldoria");
  // el worker tiene que estar activo y controlando la pestaña antes de la primera reproducción
  await gm.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => gm.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);

  const pageTitle = await pageWithAudio(gm, "Canción guardada");
  const cachedCount = () =>
    gm.evaluate(async () => (await (await caches.open("wiki-audio-v1")).keys()).length);

  await shown(gm).getByRole("button", { name: "Reproducir" }).click();
  await expect.poll(cachedCount).toBe(1);
  expect(downloads).toHaveLength(1);
  const assetId = await gm.evaluate(() => document.querySelector("audio")!.src.split("/").pop()!);

  // recargar la página y reproducir de nuevo: sale de la caché, sin descargar nada más
  await gm.reload();
  await expect(gm.getByRole("heading", { name: pageTitle, level: 1 })).toBeVisible();
  await shown(gm).getByRole("button", { name: "Reproducir" }).click();
  await expect.poll(() => gm.evaluate(() => document.querySelector("audio")?.readyState)).toBe(4);
  expect(downloads).toHaveLength(1);

  // en el mismo dispositivo entra Ana, que no puede leer ese audio (la página nace oculta): 404 y la entrada se borra
  await gm.context().clearCookies();
  await signIn(gm, "ana@wiki.local");
  await gm.goto("/w/eldoria");
  const status = await gm.evaluate(
    async (id) => (await fetch(`/w/eldoria/audio/${id}`)).status,
    assetId,
  );
  expect(status).toBe(404);
  await expect.poll(cachedCount).toBe(0);
});
