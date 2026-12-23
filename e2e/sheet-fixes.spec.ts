import { expect, type Page, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import {
  PASSWORD,
  editData,
  lobosSheetHref,
  openBar,
  openDice,
  openNow,
  openPart,
  person,
  solidPng,
} from "./helpers";

// Las correcciones de la ficha: la barra editada se guarda, la habilidad muestra su costo y tira, la moneda propia, la tirada
// con nombre y la portada subida desde «Imágenes». Ana juega a Lyra; cada prueba borra lo que crea.
const run = Date.now().toString(36);

async function openLive(page: Page, href: string) {
  await page.goto(href);
  await expect(page.locator("[data-live-sheet=on]")).toBeAttached({ timeout: 15_000 });
  await page.waitForLoadState("networkidle");
}

async function saved(page: Page) {
  await expect(page.locator("[data-sheet-saving=no]")).toBeAttached();
}

const showTab = async (page: Page, name: string) => {
  await page
    .getByRole("tablist", { name: "Subpáginas de la ficha" })
    .getByRole("tab", { name, exact: true })
    .click();
  const panel = page.getByRole("tabpanel", { name });
  await expect(panel).toBeVisible();
  return panel;
};

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

let lyra = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  const gm = await person(browser, "gm@wiki.local");
  lyra = await lobosSheetHref(gm, "Lyra");
  await gm.context().close();
});

test("una barra nueva se edita sin entrar a «Editar», y al recargar sigue con su nombre y su máximo", async ({
  browser,
}) => {
  const before = `Furia ${run}`;
  const after = `Ira ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  await openLive(ana, lyra);
  await openNow(ana);
  await ana.getByRole("button", { name: "Agregar recurso", exact: true }).click();
  const dialog = ana.getByRole("dialog", { name: "Agregar recurso" });
  await dialog.getByRole("button", { name: "Crear nueva", exact: true }).click();
  await dialog.getByLabel("Nombre", { exact: true }).fill(before);
  await dialog.getByLabel("Máximo", { exact: true }).fill("8");
  await dialog.getByRole("button", { name: "Crear y agregar", exact: true }).click();
  await expect(ana.getByRole("progressbar", { name: before }).first()).toHaveAttribute(
    "aria-valuenow",
    "8",
  );

  await openBar(ana, before);
  await ana.getByRole("button", { name: `Cambiar la barra ${before}` }).click();
  const form = ana.getByRole("form", { name: `Cambiar la barra ${before}` });
  await form.getByLabel("Nombre", { exact: true }).fill(after);
  await form.getByLabel("Máximo", { exact: true }).fill("12");
  await form.getByRole("button", { name: "Éxito", exact: true }).click();
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(ana.getByRole("progressbar", { name: after }).first()).toBeVisible();
  await saved(ana);

  await openLive(ana, lyra);
  await openNow(ana);
  const bar = ana.getByRole("progressbar", { name: after }).first();
  await expect(bar).toHaveAttribute("aria-valuemax", "12");
  await expect(bar).toHaveAttribute("aria-valuenow", "8");
  await openBar(ana, after);
  await ana.getByRole("button", { name: `Cambiar la barra ${after}` }).click();
  await expect(
    ana
      .getByRole("form", { name: `Cambiar la barra ${after}` })
      .getByRole("button", { name: "Éxito", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");

  ana.once("dialog", (confirm) => confirm.accept());
  await ana.getByRole("button", { name: `Quitar ${after}` }).click();
  await expect(ana.getByRole("progressbar", { name: after })).toHaveCount(0);
  await ana.context().close();
});

test("una habilidad muestra su costo y la tirada de su descripción se tira con un toque", async ({
  browser,
}) => {
  const name = `Relámpago ${run}`;
  const roll = `Daño ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  await openLive(ana, lyra);
  const tab = await showTab(ana, "Habilidades");
  await tab.getByRole("button", { name: "Nueva habilidad", exact: true }).click();
  await tab.getByLabel("Nombre de la habilidad").fill(name);
  await tab.getByRole("button", { name: "Crear", exact: true }).click();
  const panel = ana.getByRole("complementary", { name, exact: true });
  await openPart(panel, "Costo, usos y avisos");
  await panel.getByRole("button", { name: "Agregar costo", exact: true }).click();
  await panel.getByLabel("Qué se gasta", { exact: true }).selectOption({ label: "Maná" });
  await panel.getByLabel("Cantidad", { exact: true }).fill("3");
  await panel.getByLabel("Cantidad", { exact: true }).press("Enter");
  await panel.getByLabel("Descripción", { exact: true }).fill(`Salta. [${roll}: 2d8 + 1]`);
  await panel.getByLabel("Descripción", { exact: true }).blur();
  await saved(ana);
  await panel.getByRole("button", { name: "Listo", exact: true }).click();

  await expect(panel.getByText("3 Maná", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: `${roll}: 2d8 + 1` }).click();
  const log = ana.getByRole("region", { name: "Registro de la partida" });
  await expect(log.getByText(roll).first()).toBeVisible({ timeout: 15_000 });

  await editData(panel);
  ana.once("dialog", (confirm) => confirm.accept());
  await panel.getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(tab.getByRole("link", { name })).toHaveCount(0);
  await ana.context().close();
});

test("la tirada con nombre queda en el registro, y un compañero la ve", async ({ browser }) => {
  const name = `Trepar ${run}`;
  const ana = await person(browser, "ana@wiki.local");
  const bruno = await person(browser, "bruno@wiki.local");
  await openLive(ana, lyra);
  const dock = await openDice(ana);
  await dock.getByLabel("Nombre de la tirada").fill(name);
  await dock.getByRole("button", { name: /^Tirar( |$)/ }).click();
  await expect(
    dock.getByRole("region", { name: "Registro de la partida" }).getByText(name).first(),
  ).toBeVisible({ timeout: 15_000 });
  // El nombre es de esa tirada: la próxima empieza sin él
  await expect(dock.getByLabel("Nombre de la tirada")).toHaveValue("");

  await openLive(bruno, lyra);
  const other = await openDice(bruno);
  await expect(
    other.getByRole("region", { name: "Registro de la partida" }).getByText(name).first(),
  ).toBeVisible({ timeout: 15_000 });
  await bruno.context().close();
  await ana.context().close();
});

test("Ana sube la portada desde «Imágenes», y Bruno no tiene ese botón", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  await openLive(ana, lyra);
  await ana.getByRole("button", { name: "Imágenes", exact: true }).click();
  await ana.getByLabel("Subir portada").setInputFiles({
    name: "spoiler-del-final.png",
    mimeType: "image/png",
    buffer: solidPng(640, 240, [30, 80, 130, 255]),
  });
  const options = ana.getByRole("dialog", { name: "Retrato y portada" });
  await expect(
    options.getByRole("button", { name: "Usar como portada", pressed: true }),
  ).toBeVisible({ timeout: 20_000 });
  expect(await options.innerHTML()).not.toContain("spoiler");

  const bruno = await person(browser, "bruno@wiki.local");
  await openLive(bruno, lyra);
  await expect(bruno.getByRole("button", { name: "Imágenes", exact: true })).toHaveCount(0);
  await bruno.context().close();
  await ana.context().close();
});

test("el GM suma una moneda propia al molde y Ana la guarda y la convierte", async ({
  browser,
}) => {
  const coin = `Gema ${run}`;
  const gm = await person(browser, "gm@wiki.local");
  await gm.goto("/w/eldoria/ajustes?s=moldes");
  await gm.waitForLoadState("networkidle");
  const row = gm.getByRole("listitem").filter({ hasText: "Predeterminada" }).first();
  await row.getByRole("button", { name: /^Editar / }).click();
  const economy = row.getByRole("region", { name: "Módulo Economía" });
  await economy.getByLabel("Campo nuevo en Economía", { exact: true }).fill(coin);
  await economy.getByLabel("Tipo del campo nuevo en Economía").selectOption({ label: "Moneda" });
  await economy.getByRole("button", { name: "Agregar campo a Economía" }).click();
  await economy.getByLabel(`Valor de ${coin}`, { exact: true }).fill("5");
  await economy.getByLabel(`Valor de ${coin}`, { exact: true }).blur();
  await row.getByRole("button", { name: "Guardar plantilla" }).click();
  await expect(row.getByText("Guardado. Las fichas no cambian")).toBeVisible();
  // El cartel de guardar: también en las fichas que ya existen
  const ask = gm.getByRole("dialog", { name: /¿Dónde lo aplico\?$/ });
  await ask.getByRole("radio", { name: /^También en las que ya existen/ }).check();
  const apply = ask.getByRole("group", { name: /^Aplicar / });
  await expect(apply.getByRole("checkbox", { name: /^Lyra · Los Lobos/ })).toBeChecked();
  await apply.getByRole("button", { name: "Ver qué cambia" }).click();
  await apply.getByRole("button", { name: /^Aplicar a \d+ fichas?$/ }).click();
  await expect(apply.getByText("Listo: la plantilla ya está aplicada.")).toBeVisible();
  await gm.context().close();

  const ana = await person(browser, "ana@wiki.local");
  await openLive(ana, lyra);
  const tab = await showTab(ana, "Inventario");
  const own = tab.getByLabel(coin, { exact: true });
  await own.fill("3");
  await own.blur();
  await saved(ana);
  await openLive(ana, lyra);
  await showTab(ana, "Inventario");
  await expect(own).toHaveValue("3");
  await tab.getByRole("button", { name: "Convertir", exact: true }).click();
  const form = tab.getByRole("form", { name: "Convertir monedas" });
  await expect(
    form.getByRole("combobox").first().locator("option", { hasText: coin }),
  ).toBeAttached();
  await ana.context().close();
});

test("un cambio hecho mientras la ficha se abría, o durante un corte, se ve sin recargar", async ({
  browser,
}) => {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) process.loadEnvFile(".env.local");
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  await client.auth.signInWithPassword({ email: "ana@wiki.local", password: PASSWORD });
  const field = await client
    .from("sheet_fields")
    .select("id, value")
    .eq("sheet_id", lyra.split("/").at(-1)!)
    .eq("key", "vida")
    .single();
  const life = field.data!.value as { current: number };
  const setLife = async (current: number) => {
    const { error } = await client.rpc("change_sheet_field", {
      p_field_id: field.data!.id,
      p_value: { current },
    });
    expect(error).toBeNull();
  };

  const ana = await person(browser, "ana@wiki.local");
  // Los avisos en vivo no se conectan hasta que la prueba lo diga
  let connect = () => {};
  const gate = new Promise<void>((resolve) => (connect = resolve));
  let sockets: { close: () => Promise<void> }[] = [];
  await ana.routeWebSocket(/\/realtime\/v1/, async (socket) => {
    await gate;
    socket.connectToServer();
    sockets.push(socket);
  });
  const bar = ana.getByRole("progressbar", { name: "Vida" }).first();
  try {
    await ana.goto(lyra);
    await openNow(ana);
    await expect(bar).toHaveAttribute("aria-valuenow", String(life.current));
    await setLife(life.current - 1);
    await ana.waitForTimeout(3000); // que el aviso salga y se pierda antes de conectar
    connect();
    await expect(bar).toHaveAttribute("aria-valuenow", String(life.current - 1));

    // Se corta y vuelve: lo que cambió en el medio también aparece
    await expect(ana.locator("[data-live-sheet=on]")).toBeAttached();
    const open = sockets;
    sockets = [];
    await Promise.all(open.map((socket) => socket.close()));
    await setLife(life.current - 2);
    await expect(bar).toHaveAttribute("aria-valuenow", String(life.current - 2));
  } finally {
    await setLife(life.current);
    await ana.context().close();
  }
});
