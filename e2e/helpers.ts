import { type Browser, type Page } from "@playwright/test";

// Piezas que comparten varios e2e (audio, mapas, canario). Cada archivo `.spec.ts` es independiente: lo que no
// se reutiliza fuera de él se queda en el propio archivo.
export const PASSWORD = "wiki-local-1234"; // solo existe en la base local (supabase/seed.sql)

export async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/panel");
}

/** Una persona con su propio navegador (contexto aparte) y la sesión ya iniciada. */
export async function person(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, email);
  return page;
}

export const tree = (page: Page) => page.getByRole("navigation", { name: "Páginas" });
/** La página abierta. (Next guarda las anteriores ocultas en el HTML para volver rápido.) */
export const shown = (page: Page) => page.locator("article").filter({ visible: true });

/** El GM juega en «Los Lobos» (en una base limpia no hay partida en curso) para poder revelarle cosas. */
export async function playLosLobos(gm: Page) {
  await gm.goto("/w/eldoria");
  // (con la página ya lista: elegir antes de tiempo no llega a guardarse)
  await gm.waitForLoadState("networkidle");
  const current = gm.getByLabel("Partida en curso");
  if (!(await current.locator("option:checked").textContent())?.includes("Los Lobos")) {
    await Promise.all([
      gm.waitForResponse((response) => response.request().method() === "POST"),
      current.selectOption({ label: "⚔ La guerra del norte · Los Lobos" }),
    ]);
    await gm.reload();
  }
}

/** Elige el personaje con el que se juega («Lyra · Los Lobos») y espera a que el servidor lo guarde. */
export async function playAs(page: Page, label: string) {
  await page.waitForLoadState("networkidle");
  const select = page.getByLabel("Jugando como");
  if ((await select.locator("option:checked").textContent())?.includes(label)) return;
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST"),
    select.selectOption({ label: `🧝 ${label}` }),
  ]);
}

/** Ana juega a Lyra en «Los Lobos» (en una base limpia puede no tener personaje activo). */
export const playAsLyra = (page: Page) => playAs(page, "Lyra · Los Lobos");

/**
 * Apunta todas las respuestas que contengan alguno de los textos vigilados (se revisan al final).
 * Se leen al terminar cada petición: así el cuerpo ya llegó entero (las respuestas en
 * streaming que el navegador corta al navegar nunca "terminan" y no se pueden leer).
 */
export function watchLeaks(page: Page, markers: string[] = ["CANARIO-"]) {
  const leaks: string[] = [];
  const reads: Promise<void>[] = [];
  page.on("requestfinished", (request) => {
    reads.push(
      (async () => {
        // Si el navegador ya se cerró (fin del test), esa respuesta ya no cuenta: el test terminó
        // de revisar antes. Sin el catch, el error sale fuera del test y lo marca como fallido.
        const response = await request.response().catch(() => null);
        const body = await response?.text().catch(() => ""); // redirecciones: sin cuerpo
        if (markers.some((marker) => body?.includes(marker)))
          leaks.push(`${response?.status()} ${request.url()}`);
      })(),
    );
  });
  return async () => {
    await Promise.all(reads);
    return leaks;
  };
}
