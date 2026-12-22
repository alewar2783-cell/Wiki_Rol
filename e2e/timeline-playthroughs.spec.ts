import { expect, type Page, test } from "@playwright/test";
import { addToTimeline, person, playAsLyra, watchLeaks } from "./helpers";

// Las partidas en la línea de tiempo (F11c) con los usuarios del seed. El seed ya trae el inicio de «La guerra del
// norte», el «hoy» de «Los Lobos» y tres eventos de partida (Los Lobos, Solo de Ana y Arena); lo de Arena y de «El
// desierto» (donde Ana no juega) lleva el canario: ni el título (CANARIO-…), ni el inicio (440137), ni el «hoy»
// (450211). El GM marca el inicio de la campaña desde la pantalla y crea un evento de «Solo de Ana»; Ana lo ve en la
// línea y en «En tu partida…» de la página enlazada; Bruno (Los Lobos y Arena, no «Solo de Ana») no. La prueba borra
// el evento en `afterEach`, que corre aunque se haya pasado de tiempo.

const LINE = "/w/eldoria/linea?linea=e1d00000-0000-4000-8000-000000007100";
const PAGE = "/w/eldoria/p/e1d00000-0000-4000-8000-000000000102"; // «Puerto Niebla», visible para todos
const run = Date.now().toString(36);

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

let cleanup: (() => Promise<void>) | null = null;
test.afterEach(async () => {
  const pending = cleanup;
  cleanup = null;
  await pending?.();
});

test("el GM marca el inicio y crea un evento de una partida; solo esa partida lo ve", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const gm = await person(browser, "gm@wiki.local");
  const ana = await person(browser, "ana@wiki.local");
  const bruno = await person(browser, "bruno@wiki.local");
  const anaLeaks = watchLeaks(ana, ["CANARIO-", "440137", "450211"]);
  const brunoLeaks = watchLeaks(bruno, [`Solo de Ana ${run}`, "Lyra vuelve sola"]);
  const title = `Solo de Ana ${run}`;
  gm.on("dialog", (dialog) => void dialog.accept());
  cleanup = async () => {
    await gm.goto(LINE);
    await gm.waitForLoadState("networkidle");
    await gm.getByRole("button", { name: "Lista", exact: true }).click();
    const own = gm.getByRole("button", { name: new RegExp(title) });
    if (await own.count()) {
      await own.first().click();
      await gm.getByRole("region", { name: title }).getByRole("button", { name: "Editar" }).click();
      await gm.getByRole("button", { name: "Borrar evento" }).click();
      await expect(gm.getByRole("button", { name: new RegExp(title) })).toHaveCount(0);
    }
    await gm.context().close();
    await ana.context().close();
    await bruno.context().close();
  };

  // El GM marca el inicio de la campaña (el año 1201: el mismo día que ya trae el seed) y ve las banderitas
  await gm.goto(LINE);
  await gm.waitForLoadState("networkidle"); // un clic antes de tiempo no llega
  await gm.getByRole("button", { name: "Lista", exact: true }).click();
  await addToTimeline(gm, "Marcar inicio de campaña");
  const year = gm.getByRole("spinbutton", { name: "Año" });
  await year.fill("1201");
  await year.press("Enter");
  await Promise.all([
    gm.waitForResponse((one) => one.request().method() === "POST"),
    gm.getByRole("button", { name: "Guardar", exact: true }).click(),
  ]);
  const gmMain = gm.getByRole("main");
  await expect(gmMain).toContainText("La guerra del norte empieza");
  await expect(gmMain).toContainText("hoy · Los Lobos");

  // Un evento después del inicio pregunta de qué partida es: se elige «Solo de Ana», y lo ve «Como la línea»
  await addToTimeline(gm, "Nuevo evento");
  const form = gm.getByRole("region", { name: "Nuevo evento" });
  await form.getByRole("textbox", { name: "Título" }).fill(title);
  const start = form
    .getByRole("group", { name: "Inicio" })
    .getByRole("spinbutton", { name: "Año" });
  await start.fill("1203");
  await start.press("Enter");
  await expect(form.getByText("¿De qué partida es?")).toBeVisible();
  await expect(form.getByRole("button", { name: "Guardar", exact: true })).toBeDisabled();
  await form.getByRole("radio", { name: "Solo de Ana" }).check();
  await form.getByRole("searchbox").fill("Puerto Niebla");
  await form.getByRole("button", { name: /^Puerto Niebla/ }).click();
  await form.getByRole("radio", { name: "Como la línea" }).check();
  await Promise.all([
    gm.waitForResponse((one) => one.request().method() === "POST"),
    form.getByRole("button", { name: "Guardar", exact: true }).click(),
  ]);
  await expect(form).toHaveCount(0);
  await expect(gmMain).toContainText(title);
  // El GM puede filtrar por una partida, desde «Filtros»
  await gm.getByRole("button", { name: "Filtros", exact: true }).click();
  await gm
    .getByRole("combobox", { name: "Ver:" })
    .selectOption({ label: "Partida Arena (El desierto)" });
  await expect(gmMain).toContainText("CANARIO-7e5b1a94-arena");
  await expect(gmMain).not.toContainText(title);

  // Ana (Lyra) ve las dos partidas suyas, su «hoy» y el inicio de su campaña; nada de Arena ni de «El desierto»
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(LINE);
  await ana.waitForLoadState("networkidle");
  const anaMain = ana.getByRole("main");
  for (const mode of ["Línea", "Lista"]) {
    await ana.getByRole("button", { name: mode, exact: true }).click();
    // (en «Línea» los eventos cercanos se juntan en un recuadro: los títulos se miran en «Lista»)
    if (mode === "Lista") {
      await expect(anaMain).toContainText("Los Lobos cruzan el paso");
      await expect(anaMain).toContainText("Lyra vuelve sola");
      await expect(anaMain).toContainText(title);
    }
    await expect(anaMain).toContainText("La guerra del norte empieza");
    await expect(anaMain).toContainText("hoy · Los Lobos");
    await expect(anaMain).not.toContainText("CANARIO-");
    await expect(anaMain).not.toContainText("Arena");
    await expect(anaMain).not.toContainText("El desierto");
  }
  // Un jugador no tiene los controles del GM
  await expect(ana.getByRole("button", { name: "Añadir", exact: true })).toHaveCount(0);

  // «En tu partida…» en la página enlazada: los de Ana, no el de Arena
  await ana.goto(PAGE);
  await ana.waitForLoadState("networkidle");
  const section = ana.getByRole("region", { name: "En tu partida…" });
  await expect(section).toContainText("Los Lobos cruzan el paso");
  await expect(section).toContainText(title);
  await expect(section).not.toContainText("CANARIO-");

  // En un celular (375 px) no se desborda, ni la línea ni la página
  await ana.setViewportSize({ width: 375, height: 812 });
  expect(await overflow(ana)).toBeLessThanOrEqual(0);
  await ana.goto(LINE);
  await ana.waitForLoadState("networkidle");
  await expect(anaMain).toContainText("hoy · Los Lobos");
  expect(await overflow(ana)).toBeLessThanOrEqual(0);

  // Bruno (Los Lobos y Arena) ve lo de sus partidas, no lo de «Solo de Ana»
  await bruno.goto(LINE);
  await bruno.waitForLoadState("networkidle");
  await bruno.getByRole("button", { name: "Lista", exact: true }).click();
  const brunoMain = bruno.getByRole("main");
  await expect(brunoMain).toContainText("Los Lobos cruzan el paso");
  await expect(brunoMain).not.toContainText(title);
  await expect(brunoMain).not.toContainText("Lyra vuelve sola");
  await bruno.goto(PAGE);
  await bruno.waitForLoadState("networkidle");
  await expect(bruno.getByRole("region", { name: "En tu partida…" })).not.toContainText(title);

  expect(await anaLeaks()).toEqual([]);
  expect(await brunoLeaks()).toEqual([]);
});
