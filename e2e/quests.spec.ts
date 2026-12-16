import { expect, type Page, test } from "@playwright/test";
import { person, playAsLyra, watchLeaks } from "./helpers";

// Misiones y diario de misiones (F11d) con los usuarios del seed. El seed trae, en «La guerra del norte», tres misiones:
// «Escoltar a la Capitana Vesna» (en curso en «Los Lobos», con una página oculta que sale como «???» y fechas sugeridas
// 436611…), «Cartas para el norte» (disponible solo en «Solo de Ana») y una oculta con título CANARIO-9d4f2a6e-mision, su
// página oculta (…71a2) y fechas sugeridas (437123…). Ana juega «Los Lobos» y «Solo de Ana»; Bruno juega «Los Lobos» y «Arena»: de
// «Solo de Ana» no puede recibir nada. Nada de lo oculto, ni las fechas sugeridas, le llega a ninguno. El GM crea una misión,
// la revela a «Solo de Ana» y la completa proponiendo el evento. La prueba borra todo en `afterEach`, que corre aunque se
// haya pasado de tiempo.

const MISSIONS = "/w/eldoria/misiones";
const LINE = "/w/eldoria/linea?linea=e1d00000-0000-4000-8000-000000007100";
const run = Date.now().toString(36);

// Lo que no puede llegarle a Ana ni a Bruno: los títulos y las fechas sugeridas de lo oculto, y los ids de sus páginas
const SECRETS = [
  "CANARIO-9d4f2a6e", // la misión oculta
  "CANARIO-5c2e8b17", // la página de «Escoltar…»
  "CANARIO-3b8e6f10", // la página de la misión oculta (Bruno sí recibe otros CANARIO-: los de Tork y Arena)
  "436611",
  "436999",
  "437123",
  "437456",
  "000071a1", // la página de «Escoltar…» (a ellos les llega como «???»)
  "000071a2", // la página de la misión oculta
];

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

let cleanup: (() => Promise<void>) | null = null;
test.afterEach(async () => {
  const pending = cleanup;
  cleanup = null;
  await pending?.();
});

test("el GM crea, revela y completa una misión; Ana la ve en su diario y Bruno nada; el canario no sale", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const gm = await person(browser, "gm@wiki.local");
  const ana = await person(browser, "ana@wiki.local");
  const bruno = await person(browser, "bruno@wiki.local");
  const title = `Misión E2E ${run}`;
  const eventTitle = `Evento E2E ${run}`;
  const reason = `Quiero saber ${run}`;
  const anaLeaks = watchLeaks(ana, SECRETS);
  const brunoLeaks = watchLeaks(bruno, [...SECRETS, "Cartas para el norte", title, eventTitle]);
  gm.on("dialog", (dialog) => void dialog.accept());
  ana.on("dialog", (dialog) => void dialog.accept());
  cleanup = async () => {
    // la solicitud de Ana
    await ana.goto("/w/eldoria/solicitudes");
    await ana.waitForLoadState("networkidle");
    const mine = ana.getByRole("listitem").filter({ hasText: reason });
    if (await mine.count()) {
      await Promise.all([
        ana.waitForResponse((one) => one.request().method() === "POST"),
        mine.getByRole("button", { name: "Retirar" }).click(),
      ]);
    }
    // el evento de la línea
    await gm.goto(LINE);
    await gm.waitForLoadState("networkidle");
    await gm.getByRole("button", { name: "Lista", exact: true }).click();
    const own = gm.getByRole("button", { name: new RegExp(eventTitle) });
    if (await own.count()) {
      await own.first().click();
      await gm
        .getByRole("region", { name: eventTitle })
        .getByRole("button", { name: "Editar" })
        .click();
      await gm.getByRole("button", { name: "Borrar evento" }).click();
      await expect(gm.getByRole("button", { name: new RegExp(eventTitle) })).toHaveCount(0);
    }
    // la misión (se lleva su estado)
    await gm.goto(MISSIONS);
    await gm.waitForLoadState("networkidle");
    const remove = gm.getByRole("button", { name: `Borrar: ${title}` });
    if (await remove.count()) {
      await remove.click();
      await expect(gm.getByRole("button", { name: `Borrar: ${title}` })).toHaveCount(0);
    }
    await gm.context().close();
    await ana.context().close();
    await bruno.context().close();
  };

  // El GM crea la misión en la biblioteca de «La guerra del norte» (con los textos que los jugadores sí leen)
  await gm.goto(MISSIONS);
  await gm.waitForLoadState("networkidle"); // un clic antes de tiempo no llega
  const gmMain = gm.getByRole("main");
  await expect(gmMain).toContainText("Escoltar a la Capitana Vesna");
  await expect(gmMain).toContainText("CANARIO-9d4f2a6e-mision"); // control: el GM sí lo ve
  await gm.getByRole("button", { name: "Nueva misión", exact: true }).click();
  const form = gm.getByRole("region", { name: "Nueva misión" });
  await form.getByRole("textbox", { name: "Título" }).fill(title);
  await form.getByRole("textbox", { name: "Requisitos" }).fill(`Llevar la carta ${run}`);
  await form.getByRole("textbox", { name: "Recompensas" }).fill(`Una moneda ${run}`);
  await Promise.all([
    gm.waitForResponse((one) => one.request().method() === "POST"),
    form.getByRole("button", { name: "Guardar", exact: true }).click(),
  ]);
  await expect(form).toHaveCount(0);
  await expect(gmMain).toContainText(title);

  // Todavía sin revelar a nadie: Ana no la ve (nace oculta)
  await ana.goto("/w/eldoria");
  await playAsLyra(ana);
  await ana.goto(MISSIONS);
  await ana.waitForLoadState("networkidle");
  await expect(ana.getByRole("main")).not.toContainText(title);

  // En el tablero, con la partida «Solo de Ana»: Disponible (directo) y después Completada (propone el evento)
  await gm.getByRole("button", { name: "Tablero", exact: true }).click();
  await gmMain.getByLabel("Partida").selectOption({ label: "Solo de Ana" });
  const state = gm.getByLabel(`Estado de «${title}»`);
  await Promise.all([
    gm.waitForResponse((one) => one.request().method() === "POST"),
    state.selectOption({ label: "Disponible" }),
  ]);
  await expect(state.locator("option:checked")).toHaveText("Disponible");
  await state.selectOption({ label: "Completada" });
  const proposal = gm.getByRole("region", { name: /pasa a «Completada»/ });
  await expect(proposal).toContainText("Solo de Ana");
  await proposal.getByRole("textbox", { name: "Título" }).fill(eventTitle);
  const year = proposal
    .getByRole("group", { name: "Inicio" })
    .getByRole("spinbutton", { name: "Año" });
  await year.fill("1203");
  await year.press("Enter");
  await proposal.getByRole("radio", { name: "Como la línea" }).check();
  await Promise.all([
    gm.waitForResponse((one) => one.request().method() === "POST"),
    proposal.getByRole("button", { name: "Guardar el evento" }).click(),
  ]);
  await expect(proposal).toHaveCount(0);
  await expect(state.locator("option:checked")).toHaveText("Completada");
  await expect(gmMain).toContainText("Con evento en la línea");

  // Ana: su diario trae las dos partidas, con lo revelado y nada más
  await ana.reload();
  await ana.waitForLoadState("networkidle");
  const anaMain = ana.getByRole("main");
  const solo = anaMain.locator("section").filter({ hasText: "Solo de Ana · La guerra del norte" });
  await expect(solo).toContainText(title);
  await expect(solo).toContainText("Completada");
  await expect(solo).toContainText(`Llevar la carta ${run}`);
  await expect(solo).toContainText(`Una moneda ${run}`);
  await expect(solo).toContainText("Cartas para el norte");
  const wolves = anaMain.locator("section").filter({ hasText: "Los Lobos · La guerra del norte" });
  await expect(wolves).toContainText("Escoltar a la Capitana Vesna");
  await expect(wolves).toContainText("En curso");
  // (el enlace con «Cartas…» no llega a Los Lobos: allí esa misión está oculta)
  await expect(wolves).not.toContainText("Cartas para el norte");
  await expect(wolves).not.toContainText("Requiere");
  await expect(anaMain).toContainText("???");
  await expect(anaMain).not.toContainText("CANARIO-");
  await expect(anaMain).not.toContainText("Bitácora de la escolta");
  // La línea de tiempo muestra el evento propuesto
  await ana.goto(LINE);
  await ana.waitForLoadState("networkidle");
  await ana.getByRole("button", { name: "Lista", exact: true }).click();
  await expect(ana.getByRole("main")).toContainText(eventTitle);
  await expect(ana.getByRole("main")).not.toContainText("CANARIO-");

  // Pedir información desde el «???» de «Escoltar…» funciona (y no filtra la página)
  await ana.goto(MISSIONS);
  await ana.waitForLoadState("networkidle");
  const card = anaMain.getByRole("listitem").filter({ hasText: "Escoltar a la Capitana Vesna" });
  await card.getByRole("button", { name: "Solicitar información" }).click();
  const ask = anaMain.getByRole("form", { name: "Pedir información al GM" });
  await ask.getByRole("textbox").first().fill(reason);
  await Promise.all([
    ana.waitForResponse((one) => one.request().method() === "POST"),
    ask.getByRole("button", { name: "Enviar solicitud" }).click(),
  ]);
  await expect(anaMain).toContainText("Solicitud enviada");
  await ana.goto("/w/eldoria/solicitudes");
  await expect(ana.getByRole("listitem").filter({ hasText: reason })).toContainText(
    "Desde una misión: Escoltar a la Capitana Vesna",
  );
  await expect(ana.getByRole("main")).not.toContainText("CANARIO-");

  // En un celular (375 px): ni el diario ni la pantalla del GM se desbordan
  await ana.setViewportSize({ width: 375, height: 812 });
  await ana.goto(MISSIONS);
  await ana.waitForLoadState("networkidle");
  await expect(anaMain).toContainText(title);
  expect(await overflow(ana)).toBeLessThanOrEqual(0);
  await gm.setViewportSize({ width: 375, height: 812 });
  await gm.goto(MISSIONS);
  await gm.waitForLoadState("networkidle");
  await expect(gmMain).toContainText(title);
  expect(await overflow(gm)).toBeLessThanOrEqual(0);
  await gm.getByRole("button", { name: "Tablero", exact: true }).click();
  expect(await overflow(gm)).toBeLessThanOrEqual(0);

  // Bruno (solo «Los Lobos»): ve lo de su partida y nada de «Solo de Ana» ni de lo oculto
  await bruno.goto(MISSIONS);
  await bruno.waitForLoadState("networkidle");
  const brunoMain = bruno.getByRole("main");
  await expect(brunoMain).toContainText("Escoltar a la Capitana Vesna");
  await expect(brunoMain).toContainText("???");
  await expect(brunoMain).not.toContainText("Solo de Ana");
  await expect(brunoMain).not.toContainText("Cartas para el norte");
  await expect(brunoMain).not.toContainText(title);
  await expect(brunoMain).not.toContainText("CANARIO-9d4f2a6e");
  await bruno.goto(LINE);
  await bruno.waitForLoadState("networkidle");
  await bruno.getByRole("button", { name: "Lista", exact: true }).click();
  await expect(bruno.getByRole("main")).not.toContainText(eventTitle);

  expect(await anaLeaks()).toEqual([]);
  expect(await brunoLeaks()).toEqual([]);
});
