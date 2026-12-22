import { expect, type Locator, type Page, test } from "@playwright/test";
import { addToTimeline, openGmTools, person, playAsLyra, watchLeaks } from "./helpers";

// La línea de tiempo (F11b) de punta a punta, con los usuarios del seed. El GM arma una línea con un carril y tres
// eventos (todos nacen ocultos) y revela uno, que enlaza a una página que Ana no ve. Lo que sigue oculto lleva
// CANARIO- en el título: no puede aparecer en ninguna respuesta que le llegue a Ana. La prueba borra la línea y retira
// la solicitud en `afterEach`, que corre aunque se haya pasado de tiempo.

const LINE = "/w/eldoria/linea";
const PAGE = "/w/eldoria/p/e1d00000-0000-4000-8000-000000000102"; // «Puerto Niebla», visible para todos
const HIDDEN_PAGE = "El traidor"; // oculta al GM

// (títulos únicos: en la base local pueden quedar restos de una ejecución cortada)
const run = Date.now().toString(36);

/** Hace algo que guarda y espera la respuesta del servidor. */
async function saving(page: Page, action: () => Promise<unknown>) {
  await Promise.all([page.waitForResponse((one) => one.request().method() === "POST"), action()]);
}

/** Escribe el título y el año de inicio en el formulario de un evento. */
async function fillEvent(form: Locator, title: string, year: string) {
  await form.getByRole("textbox", { name: "Título" }).fill(title);
  const field = form
    .getByRole("group", { name: "Inicio" })
    .getByRole("spinbutton", { name: "Año" });
  await field.fill(year);
  await field.press("Enter");
}

let cleanup: (() => Promise<void>) | null = null;
test.afterEach(async () => {
  const pending = cleanup;
  cleanup = null;
  await pending?.();
});

test("el GM arma una línea y revela un evento; Ana ve solo ese y pide información desde «???»", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const gm = await person(browser, "gm@wiki.local");
  const ana = await person(browser, "ana@wiki.local");
  const leaks = watchLeaks(ana);

  const name = `E2E línea ${run}`;
  const lane = `Carril ${run}`;
  const shownEvent = `Revelado ${run}`;
  const secret = `CANARIO-e2e-${run}`;
  const fromPage = `CANARIO-pagina-${run}`;
  const reason = `Quiero saber ${run}`;
  let lineUrl = "";
  gm.on("dialog", (dialog) => void dialog.accept());
  ana.on("dialog", (dialog) => void dialog.accept());

  // La línea y su carril
  await gm.goto(LINE);
  await gm.waitForLoadState("networkidle"); // un clic antes de tiempo no llega
  const settingsButton = gm.getByRole("button", { name: "Líneas y carriles" });
  const settings = gm.getByRole("region", { name: "Líneas y carriles" });
  await settingsButton.click();
  const block = settings
    .locator("div")
    .filter({ has: gm.getByRole("heading", { name: "Nueva línea de tiempo" }) })
    .last();
  await block.getByRole("textbox", { name: "Nombre" }).fill(name);
  await block.getByRole("button", { name: "Crear línea de tiempo" }).click();
  await expect(gm.getByRole("button", { name: `Línea: ${name}` })).toBeVisible();
  lineUrl = gm.url();
  cleanup = async () => {
    await ana.goto("/w/eldoria/solicitudes");
    await ana.waitForLoadState("networkidle");
    const mine = ana.getByRole("listitem").filter({ hasText: reason });
    if (await mine.count()) {
      await saving(ana, () => mine.getByRole("button", { name: "Retirar" }).click());
    }
    await gm.goto(lineUrl);
    await gm.waitForLoadState("networkidle");
    await settingsButton.click();
    await settings.getByRole("button", { name: "Borrar línea" }).click();
    await gm.waitForURL((url) => url.href !== lineUrl);
    await gm.context().close();
    await ana.context().close();
  };
  await gm.waitForLoadState("networkidle");
  await settingsButton.click();
  await settings.getByRole("textbox", { name: "Nuevo carril" }).fill(lane);
  await settings.getByRole("button", { name: "Agregar carril" }).click();
  await expect(
    settings.getByRole("textbox", { name: `Nombre del carril «${lane}»` }),
  ).toBeVisible();
  await settingsButton.click();

  // Dos eventos desde la línea: uno enlazado a una página oculta, en el carril, y uno secreto
  const form = gm.getByRole("region", { name: "Nuevo evento" });
  await addToTimeline(gm, "Nuevo evento");
  await fillEvent(form, shownEvent, "1100");
  await form.getByRole("combobox", { name: "Carril" }).selectOption({ label: lane });
  await form.getByRole("searchbox").fill(HIDDEN_PAGE);
  await form.getByRole("button", { name: new RegExp(`^${HIDDEN_PAGE}`) }).click();
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);

  await addToTimeline(gm, "Nuevo evento");
  await fillEvent(form, secret, "1110");
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);

  // El tercero, desde una página (llega con el título y el enlace puestos)
  await gm.goto(PAGE);
  await gm.waitForLoadState("networkidle");
  await openGmTools(gm);
  await gm.getByRole("button", { name: "Agregar a la línea de tiempo" }).click();
  await expect(form.getByRole("textbox", { name: "Título" })).toHaveValue("Puerto Niebla");
  await expect(form).toContainText("Enlazada: Puerto Niebla");
  await form.getByRole("combobox", { name: "Línea de tiempo" }).selectOption({ label: name });
  await fillEvent(form, fromPage, "1120");
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);

  // Revela uno desde la Lista
  await gm.goto(lineUrl);
  await gm.waitForLoadState("networkidle");
  await gm.getByRole("button", { name: "Lista", exact: true }).click();
  await expect(gm.getByRole("main")).toContainText(fromPage);
  await gm.getByRole("checkbox", { name: `Marcar «${shownEvent}»` }).check();
  const marked = gm.getByRole("region", { name: "1 evento marcado" });
  await marked.getByRole("radio", { name: "Como la línea" }).check();
  await marked.getByRole("button", { name: "Cambiar quién los ve" }).click();
  await expect(marked).toHaveCount(0);

  // Ana (Lyra) lo ve en Línea y en Lista, y nada de lo oculto
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(lineUrl);
  await ana.waitForLoadState("networkidle");
  const main = ana.getByRole("main");
  const event = main.getByRole("button", { name: new RegExp(shownEvent) });
  for (const mode of ["Línea", "Lista"]) {
    await ana.getByRole("button", { name: mode, exact: true }).click();
    await expect(event).toBeVisible();
    await expect(main).toContainText(lane);
    await expect(main).not.toContainText("CANARIO-");
  }

  // La página enlazada es «???»: desde ahí pide información
  await event.click();
  const detail = ana.getByRole("region", { name: shownEvent });
  await expect(detail).toContainText("???");
  await expect(detail).not.toContainText(HIDDEN_PAGE);
  await detail.getByRole("button", { name: "Solicitar información" }).click();
  await detail.getByRole("textbox").fill(reason);
  await saving(ana, () => detail.getByRole("button", { name: "Enviar" }).click());
  await expect(detail).toContainText("Solicitud enviada");
  await ana.goto("/w/eldoria/solicitudes");
  await expect(ana.getByRole("listitem").filter({ hasText: reason })).toContainText(
    `Desde la línea de tiempo: ${shownEvent}`,
  );

  // En un celular (375 px) sale la Lista y no se desborda, tampoco con el detalle abierto
  await ana.setViewportSize({ width: 375, height: 812 });
  await ana.goto(lineUrl);
  await ana.waitForLoadState("networkidle");
  await expect(ana.getByRole("button", { name: "Lista", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await event.click();
  await expect(detail).toBeVisible();
  const overflow = await ana.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  expect(await leaks()).toEqual([]);
});

test("el menú lleva a la vista en paralelo, con un filtro por línea", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  const leaks = watchLeaks(ana);
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(LINE);
  await ana.waitForLoadState("networkidle");

  await ana.getByRole("button", { name: /^Línea: / }).click();
  const menu = ana.getByRole("navigation", { name: "Líneas de tiempo" });
  await menu.getByRole("link", { name: "Ver todas en paralelo" }).click();
  await ana.waitForURL(/vista=todas/);

  const filters = ana.getByRole("group", { name: "Líneas a mostrar" });
  const chip = filters.getByRole("button", { name: "Historia de Eldoria" });
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await expect(ana.getByRole("main")).not.toContainText("CANARIO-");
  expect(await leaks()).toEqual([]);
  await ana.context().close();
});
