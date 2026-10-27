import { expect, type Page, test } from "@playwright/test";

// Test canario (PERMISSIONS §9.2): el seed esconde textos "CANARIO-…" en todo lo que Ana no
// debe ver. Se navega como Ana y se lee CADA respuesta que le llega; si aparece uno, hay una fuga.
const CANARY = "CANARIO-";
const PASSWORD = "wiki-local-1234"; // solo existe en la base local (supabase/seed.sql)

// Páginas del mundo demo que Ana no puede ver: oculta al GM, de Arena, de Tork, carpeta oculta
// y papelera. Abrirlas escribiendo la URL tiene que dar 404 sin filtrar nada.
const HIDDEN_PAGES = ["104", "108", "111", "112", "114"].map(
  (suffix) => `/w/eldoria/p/e1d00000-0000-4000-8000-000000000${suffix}`,
);

/**
 * Apunta todas las respuestas que contengan un canario (se revisan al final).
 * Se leen al terminar cada petición: así el cuerpo ya llegó entero (las respuestas en
 * streaming que el navegador corta al navegar nunca "terminan" y no se pueden leer).
 */
function watchLeaks(page: Page) {
  const leaks: string[] = [];
  const reads: Promise<void>[] = [];
  page.on("requestfinished", (request) => {
    reads.push(
      (async () => {
        // Si el navegador ya se cerró (fin del test), esa respuesta ya no cuenta: el test terminó
        // de revisar antes. Sin el catch, el error sale fuera del test y lo marca como fallido.
        const response = await request.response().catch(() => null);
        const body = await response?.text().catch(() => ""); // redirecciones: sin cuerpo
        if (body?.includes(CANARY)) leaks.push(`${response?.status()} ${request.url()}`);
      })(),
    );
  });
  return async () => {
    await Promise.all(reads);
    return leaks;
  };
}

async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/panel");
}

const tree = (page: Page) => page.getByRole("navigation", { name: "Páginas" });

/** Elige la participación activa y espera a que el servidor la guarde. */
async function playAs(page: Page, label: string) {
  const select = page.getByLabel("Jugando como");
  if ((await select.locator("option:checked").textContent())?.includes(label)) return;
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST"),
    select.selectOption({ label: `🧝 ${label}` }),
  ]);
}

test("el secreto nunca viaja: Ana no recibe ningún CANARIO", async ({ page }) => {
  test.setTimeout(120_000); // recorre muchas páginas; en modo desarrollo cada una se compila la 1.ª vez
  const leaksSoFar = watchLeaks(page);
  await signIn(page, "ana@wiki.local");

  await page.goto("/w/eldoria");
  await expect(page.getByRole("heading", { name: "Eldoria", level: 1 })).toBeVisible();
  await playAs(page, "Lyra · Los Lobos"); // punto de partida conocido

  // Recorre todas las páginas que el árbol le muestra
  const links = await tree(page).getByRole("link").all();
  const hrefs = await Promise.all(links.map((link) => link.getAttribute("href")));
  const pagePaths = hrefs.filter((href): href is string => !!href?.includes("/p/"));
  expect(pagePaths.length).toBeGreaterThan(5);
  for (const path of pagePaths) {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
  }

  // La página revelada dentro de la carpeta oculta: ruta con ??? (S-02)
  await tree(page).getByRole("link", { name: "Profecía revelada" }).click();
  await expect(page.getByRole("navigation", { name: "Ruta" })).toContainText("???");

  // Con Lyra · Los Lobos activa, lo de "Solo de Ana" lleva el aviso (R-02)…
  await tree(page).getByRole("link", { name: "La cueva de Lyra" }).click();
  await expect(page.getByText("¡El personaje no sabe esto!")).toBeVisible();

  // …y al cambiar a Lyra · Solo de Ana, el aviso pasa a lo de Los Lobos
  await playAs(page, "Lyra · Solo de Ana");
  await tree(page).getByRole("link", { name: "Fortaleza de Hierro" }).click();
  await expect(page.getByText("¡El personaje no sabe esto!")).toBeVisible();
  await playAs(page, "Lyra · Los Lobos"); // deja la base como estaba

  // Escribir a mano la URL de algo oculto, la papelera o los ajustes del GM: 404
  for (const path of [...HIDDEN_PAGES, "/w/eldoria/papelera", "/w/eldoria/ajustes"]) {
    await page.goto(path);
    // soft: si falla, sigue hasta el final para listar también qué se filtró
    await expect.soft(page.getByText("Página no encontrada"), path).toBeVisible();
  }

  expect(await leaksSoFar()).toEqual([]);
});

test("control: el GM sí recibe los CANARIO (el detector funciona)", async ({ page }) => {
  const leaksSoFar = watchLeaks(page);
  await signIn(page, "gm@wiki.local");
  await page.goto("/w/eldoria");
  await expect(tree(page)).toContainText("El traidor");
  expect((await leaksSoFar()).length).toBeGreaterThan(0);
});
