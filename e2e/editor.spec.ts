import { type Browser, type CDPSession, expect, type Page, test } from "@playwright/test";
import {
  createPageFromList,
  PASSWORD,
  playAsLyra,
  playLosLobos,
  revealToCurrent,
  shown,
  editPage,
} from "./helpers";

// El editor de páginas (bloques tipo Notion): arrastrar, formatos, menú «+»/«/», tablas y código, en
// el escritorio y en el celular (375 px, con el dedo). Cada prueba crea su propia página.

/** Entra con una cuenta del seed. Espera a que la pantalla de entrada termine de cargar: si no, el formulario se reinicia al hidratarse. */
async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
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

async function newPage(gm: Page, prefix: string): Promise<string> {
  const title = `${prefix} ${Date.now().toString(36)}`;
  await gm.goto("/w/eldoria");
  await createPageFromList(gm, title);
  await expect(gm.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  return title;
}

const rows = (page: Page) => shown(page).locator("[data-block-row]");
const texts = async (page: Page) =>
  (await rows(page).allInnerTexts()).map((text) => text.trim()).filter(Boolean);

/** Escribe un bloque por línea (Enter entre uno y otro). */
async function typeBlocks(page: Page, lines: string[]) {
  await shown(page).locator("[contenteditable=true]").first().click();
  for (const [index, line] of lines.entries()) {
    if (index > 0) {
      await page.keyboard.press("Enter");
      // el robot escribe más rápido de lo que el foco pasa al bloque nuevo (igual que en el canario)
      await expect(page.locator("[contenteditable=true]:focus")).toHaveText("");
    }
    await page.keyboard.type(line);
  }
  await expect(shown(page).getByText("Autoguardado", { exact: true })).toBeVisible();
}

const handleOf = (page: Page, index: number) =>
  rows(page)
    .nth(index)
    .getByRole("button", { name: /Opciones del bloque/ });

/** Arrastra el asa de un bloque con el ratón, con movimientos de a poco como una persona. */
async function dragWithMouse(page: Page, from: number, to: number, where: "before" | "after") {
  await rows(page).nth(from).hover();
  const handle = (await handleOf(page, from).boundingBox())!;
  const target = (await rows(page).nth(to).boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + 30, handle.y + 12, { steps: 5 });
  const y = where === "before" ? target.y + 3 : target.y + target.height - 3;
  await page.mouse.move(target.x + 120, y, { steps: 25 });
  await page.mouse.up();
}

/** Un toque con el dedo, a mano (Playwright solo trae «tap»): toca, arrastra y suelta. */
async function dragWithFinger(
  cdp: CDPSession,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  const send = (type: "touchStart" | "touchMove" | "touchEnd", point?: { x: number; y: number }) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: point ? [{ x: point.x, y: point.y, id: 1 }] : [],
    });
  await send("touchStart", from);
  for (let step = 1; step <= 20; step += 1) {
    await send("touchMove", {
      x: from.x + ((to.x - from.x) * step) / 20,
      y: from.y + ((to.y - from.y) * step) / 20,
    });
  }
  await send("touchEnd");
}

test("Arrastrar bloques con el ratón los reacomoda y queda guardado", async ({ browser }) => {
  const gm = await person(browser, "gm@wiki.local");
  await newPage(gm, "Arrastre");
  await typeBlocks(gm, ["Uno", "Dos", "Tres"]);
  expect(await texts(gm)).toEqual(["Uno", "Dos", "Tres"]);

  await dragWithMouse(gm, 2, 0, "before"); // «Tres» arriba de todo
  await expect.poll(() => texts(gm)).toEqual(["Tres", "Uno", "Dos"]);
  await dragWithMouse(gm, 0, 2, "after"); // y otra vez al final
  await expect.poll(() => texts(gm)).toEqual(["Uno", "Dos", "Tres"]);
  await dragWithMouse(gm, 0, 1, "after"); // soltar cerca del borde, en el hueco entre bloques
  await expect.poll(() => texts(gm)).toEqual(["Dos", "Uno", "Tres"]);

  await expect(shown(gm).getByText("Autoguardado", { exact: true })).toBeVisible();
  await gm.reload();
  await editPage(gm);
  await expect.poll(() => texts(gm)).toEqual(["Dos", "Uno", "Tres"]);
  await gm.close();
});

test("Celular (375 px): arrastrar el asa con el dedo mueve el bloque y la barra de formato no tapa el teclado", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    hasTouch: true,
    isMobile: true,
  });
  const gm = await context.newPage();
  await signIn(gm, "gm@wiki.local");
  await newPage(gm, "Dedo");
  await typeBlocks(gm, ["Uno", "Dos", "Tres"]);
  await gm.setViewportSize({ width: 375, height: 700 }); // el celular
  await expect.poll(() => gm.evaluate(() => document.documentElement.clientWidth)).toBe(375);

  // con el dedo no hay hover: el asa está siempre a la vista y mide al menos 44 px de alto
  const handle = handleOf(gm, 2);
  await expect(handle).toBeVisible();
  expect((await handle.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  // como haría una persona: se desplaza hasta el bloque (al entrar queda debajo de la barra fija de abajo)
  await handle.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const cdp = await context.newCDPSession(gm);
  const grip = (await handle.boundingBox())!;
  const first = (await rows(gm).nth(0).boundingBox())!;
  await dragWithFinger(
    cdp,
    { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 },
    { x: first.x + 100, y: first.y + 4 },
  );
  await expect.poll(() => texts(gm)).toEqual(["Tres", "Uno", "Dos"]);

  // la barra de formato queda fija abajo, en una fila que se desplaza, con botones de 44 px
  await shown(gm).locator("[contenteditable=true]").first().click();
  const bar = gm.getByRole("toolbar", { name: "Formato del texto" });
  await expect(bar).toBeVisible();
  const box = (await bar.boundingBox())!;
  expect(box.x).toBe(0);
  expect(box.width).toBeGreaterThanOrEqual(375);
  expect(box.y + box.height).toBeGreaterThan(600); // pegada al borde de abajo
  expect(
    (await bar.getByRole("button", { name: /Negrita/ }).boundingBox())!.height,
  ).toBeGreaterThanOrEqual(44);
  await context.close();
});

test("Formatos: negrita, color, resaltado y tamaño del tema; el jugador los ve y no puede editar", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  await playLosLobos(gm);
  await newPage(gm, "Formatos");
  await typeBlocks(gm, ["Texto con estilo"]);

  await gm.keyboard.press("ControlOrMeta+a");
  const bar = gm.getByRole("toolbar", { name: "Formato del texto" });
  await expect(bar).toBeVisible();
  await bar.getByRole("button", { name: /Negrita/ }).click();
  await bar.getByRole("button", { name: "Color del texto" }).click();
  await bar.getByRole("button", { name: "Rojo" }).click();
  await bar.getByRole("button", { name: "Resaltado" }).click();
  await bar.getByRole("button", { name: "Amarillo" }).click();
  await bar.getByRole("button", { name: "Tamaño" }).click();
  await bar.getByRole("button", { name: "Grande" }).click();

  const text = shown(gm).locator(".tiptap strong");
  await expect(text).toBeVisible();
  // los colores salen de variables del tema, no de valores sueltos
  const styles = await text.evaluate((element) => {
    const color = element.closest(".fmt-color-danger");
    const highlight = element.closest("[class*='fmt-hl-']");
    return {
      color: color ? getComputedStyle(color).color : null,
      var: getComputedStyle(document.documentElement).getPropertyValue("--wiki-danger").trim(),
      hasHighlight: !!highlight,
      large: !!element.closest(".fmt-size-large"),
      // (solo dentro del editor: el marco de la página sí usa estilos para repartir el espacio)
      inlineStyles: (() => {
        const root = element.closest(".tiptap");
        const around: Element[] = [...element.querySelectorAll("*")];
        for (let el: Element | null = element; el && el !== root; el = el.parentElement)
          around.push(el);
        return around.flatMap((el) => el.getAttribute("style") ?? []);
      })(),
    };
  });
  expect(styles.color).not.toBeNull();
  expect(styles.hasHighlight).toBe(true);
  expect(styles.large).toBe(true);
  expect(styles.inlineStyles).toEqual([]);
  await expect(shown(gm).getByText("Autoguardado", { exact: true })).toBeVisible();

  // el GM lo revela a la partida y Ana lo ve, formateado y sin controles de edición
  const url = gm.url();
  await revealToCurrent(gm);
  const ana = await person(browser, "ana@wiki.local");
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(url);
  const seen = shown(ana).locator(".fmt-color-danger");
  await expect(seen).toContainText("Texto con estilo");
  await expect(
    shown(ana).locator("strong .fmt-size-large, .fmt-size-large strong").first(),
  ).toBeVisible();
  await expect(shown(ana).getByRole("button", { name: /Opciones del bloque/ })).toHaveCount(0);
  await ana.close();
  await gm.close();
});

test("Insertar: el menú «/» busca en español, «+» abre el menú y la tabla y el código se editan", async ({
  browser,
}) => {
  const gm = await person(browser, "gm@wiki.local");
  await newPage(gm, "Insertar");
  await shown(gm).locator("[contenteditable=true]").first().click();

  // «/» con búsqueda sin tildes
  await gm.keyboard.type("/tabla");
  const menu = gm.getByRole("listbox", { name: "Bloques" });
  await expect(menu.getByRole("option").first()).toHaveText("Tabla");
  await gm.keyboard.press("Enter");

  const table = shown(gm).getByRole("table", { name: "Tabla" });
  await expect(table).toBeVisible();
  await table.getByLabel("Fila 1, columna 1").fill("Objeto");
  await gm.keyboard.press("Tab");
  await gm.keyboard.type("Peso");
  await table.getByLabel("Fila 2, columna 1").fill("Daga");
  await shown(gm).getByRole("button", { name: "Fila", exact: true }).click();
  await shown(gm).getByRole("button", { name: "Columna", exact: true }).click();
  await expect(table.getByRole("row")).toHaveCount(4);
  await expect(table.getByRole("row").first().getByRole("cell")).toHaveCount(4);
  await table.getByLabel("Fila 1, columna 2").click(); // «Quitar» actúa sobre la celda donde está el cursor
  await shown(gm).getByRole("button", { name: "Quitar columna" }).click();
  await expect(table.getByRole("row").first().getByRole("cell")).toHaveCount(3);

  // «+» en la última línea (un párrafo vacío debajo de la tabla) abre el menú de bloques
  const last = rows(gm).last();
  await last.hover();
  await last.getByRole("button", { name: "Añadir un bloque debajo" }).click();
  await expect(menu).toBeVisible();
  await menu.getByRole("option", { name: "Código" }).click();
  const code = shown(gm).getByLabel("Código", { exact: true });
  await code.fill("const dado = 20;");
  await expect(shown(gm).getByText("Autoguardado", { exact: true })).toBeVisible();

  await gm.reload();
  await editPage(gm);
  await expect(shown(gm).getByLabel("Fila 1, columna 2")).toHaveValue("Peso");
  await expect(shown(gm).getByLabel("Fila 2, columna 1")).toHaveValue("Daga");
  await expect(shown(gm).getByLabel("Código", { exact: true })).toHaveValue("const dado = 20;");
  await gm.close();
});
