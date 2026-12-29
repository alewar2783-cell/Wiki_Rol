import { expect, type Page, test } from "@playwright/test";
import { person } from "./helpers";

// «Mi IA»: el chat con clave propia. La IA es simulada (nunca se llama a una de verdad); la wiki y los permisos son los de
// verdad. Dar el permiso necesita la entrada de IA encendida en Supabase (E2E_IA=1, docs/PRUEBA-IA.md): sin eso se prueba hasta ahí.
const WITH_AI = process.env.E2E_IA === "1";
const KEY = "clave-inventada-para-la-prueba";

type Turn = { role: string; parts: Record<string, unknown>[] };

/** Una Gemini de mentira: usa la herramienta que le toca y después contesta con lo que leyó. */
async function fakeGemini(page: Page, plan: { tool: string; args: object; says: string }) {
  const read: string[] = [];
  await page.route("https://generativelanguage.googleapis.com/**", async (route) => {
    const request = route.request();
    if (request.headers()["x-goog-api-key"] !== KEY) {
      return route.fulfill({ status: 400, json: { error: { message: "API_KEY_INVALID" } } });
    }
    if (request.method() === "GET") {
      const models = ["gemini-flash-latest", "gemini-9-pro"].map((name) => ({
        name: `models/${name}`,
        supportedGenerationMethods: ["generateContent"],
      }));
      return route.fulfill({ json: { models } });
    }
    const { contents } = request.postDataJSON() as { contents: Turn[] };
    const result = contents.at(-1)!.parts[0]!.functionResponse;
    if (result) read.push(JSON.stringify(result));
    const part = result
      ? { text: plan.says }
      : { functionCall: { name: plan.tool, args: plan.args } };
    return route.fulfill({ json: { candidates: [{ content: { role: "model", parts: [part] } }] } });
  });
  return read;
}

const panel = (page: Page) => page.getByRole("complementary", { name: "Dados", exact: true });

async function openAssistant(page: Page) {
  await page.goto("/w/eldoria");
  await panel(page).getByRole("button", { name: "Mi IA", exact: true }).click();
}

test("la clave se prueba antes de seguir y no pasa por la wiki", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  await fakeGemini(ana, { tool: "buscar", args: {}, says: "" });
  const leaks: string[] = [];
  ana.on("request", (request) => {
    if (!request.url().includes("googleapis") && (request.postData() ?? "").includes(KEY)) {
      leaks.push(request.url());
    }
  });
  await openAssistant(ana);
  const dock = panel(ana);
  await dock.getByLabel("Tu clave").fill("mala");
  await dock.getByRole("button", { name: "Seguir", exact: true }).click();
  await expect(dock.getByRole("alert")).toHaveText("La clave no sirve. Revisá que esté completa.");
  await dock.getByLabel("Tu clave").fill(KEY);
  await dock.getByRole("button", { name: "Seguir", exact: true }).click();
  await expect(dock.getByRole("button", { name: "Permitir", exact: true })).toBeVisible();
  expect(leaks).toEqual([]);
  await ana.context().close();
});

test("pregunta, lee la wiki con sus límites, propone y se borra todo", async ({ browser }) => {
  test.skip(!WITH_AI, "Necesita la entrada de IA encendida (E2E_IA=1)");
  const ana = await person(browser, "ana@wiki.local");
  const read = await fakeGemini(ana, {
    tool: "leer_mi_ficha",
    args: {},
    says: "Tu ficha está **bien**.\n\n- Una idea",
  });
  const connections = async () => {
    await ana.goto("/conectar-ia");
    await expect(ana.getByRole("heading", { name: "Tus conexiones" })).toBeVisible();
    return ana.getByText("Chat «Mi IA»").count();
  };
  const before = await connections();
  await openAssistant(ana);
  const dock = panel(ana);
  await dock.getByLabel("Tu clave").fill(KEY);
  await dock.getByRole("button", { name: "Seguir", exact: true }).click();
  await dock.getByRole("button", { name: "Permitir", exact: true }).click();

  await dock.getByRole("button", { name: "¿Qué puedo mejorar de mi ficha?" }).click();
  const chat = dock.getByRole("log");
  await expect(chat.locator("strong")).toHaveText("bien");
  expect(read[0]).toContain("Lyra");
  expect(read[0]).not.toContain('"error"');

  // La llave de la wiki vence a la hora: con una vencida, la renueva solo y sigue
  await ana.evaluate(() => {
    const key = Object.keys(localStorage).find((one) => one.startsWith("wiki:ia:llave:"))!;
    const link = JSON.parse(localStorage.getItem(key)!) as { accessToken: string };
    localStorage.setItem(key, JSON.stringify({ ...link, accessToken: "vencida" }));
  });
  await dock.getByLabel("Tu pregunta").fill("¿Y ahora?");
  await dock.getByLabel("Tu pregunta").press("Enter");
  await expect(chat.locator("strong")).toHaveCount(2);

  // Sigue ahí al recargar, y sin volver a pedir permiso
  await ana.reload();
  await expect(chat.getByText("Una idea").first()).toBeVisible();

  await ana.unroute("https://generativelanguage.googleapis.com/**");
  const wrote = await fakeGemini(ana, {
    tool: "proponer_en_mi_ficha",
    args: { resumen: "Una nota de prueba", notas: [{ titulo: "Prueba de Mi IA", texto: "Hola." }] },
    says: "Te lo dejé propuesto.",
  });
  await dock.getByLabel("Tu pregunta").fill("Agregá una nota de prueba");
  await dock.getByLabel("Tu pregunta").press("Enter");
  await expect.poll(() => wrote[0]).toContain("result");
  await dock.getByRole("link", { name: "Revisar la propuesta" }).click();
  await expect(ana.getByText("Una nota de prueba").first()).toBeVisible();

  ana.once("dialog", (dialog) => dialog.accept());
  await dock.getByText("Opciones", { exact: true }).click();
  await dock.getByRole("button", { name: "Borrar mi clave y la charla" }).click();
  await expect(dock.getByLabel("Tu clave")).toBeVisible();
  expect(await ana.evaluate(() => Object.keys(localStorage).join())).not.toContain("wiki:ia:");
  await expect.poll(connections).toBe(before);
  await ana.context().close();
});

test("cerrar sesión corta el permiso y borra la clave", async ({ browser }) => {
  test.skip(!WITH_AI, "Necesita la entrada de IA encendida (E2E_IA=1)");
  const ana = await person(browser, "ana@wiki.local");
  await fakeGemini(ana, { tool: "buscar", args: { texto: "Vesna" }, says: "Listo" });
  await openAssistant(ana);
  const dock = panel(ana);
  await dock.getByLabel("Tu clave").fill(KEY);
  await dock.getByRole("button", { name: "Seguir", exact: true }).click();
  await dock.getByRole("button", { name: "Permitir", exact: true }).click();
  await expect(dock.getByLabel("Tu pregunta")).toBeVisible();
  const saved = await ana.evaluate(() =>
    Object.entries(localStorage)
      .find(([key]) => key.startsWith("wiki:ia:llave:"))!
      .join(),
  );
  const token = /"accessToken":"([^"]+)"/.exec(saved)![1]!;
  const ask = () =>
    ana.request.post("/api/mcp", {
      headers: { Authorization: `Bearer ${token}` },
      data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
  expect((await ask()).status()).toBe(200);

  await ana.goto("/panel");
  await ana.getByRole("button", { name: "Cuenta", exact: true }).click();
  await ana.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(ana.getByLabel("Email")).toBeVisible();
  expect(await ana.evaluate(() => Object.keys(localStorage).join())).not.toContain("wiki:ia:");
  expect((await ask()).status()).toBe(401);
  await ana.context().close();
});

test("en el celular se abre desde la hoja de abajo", async ({ browser }) => {
  const ana = await person(browser, "ana@wiki.local");
  await ana.setViewportSize({ width: 375, height: 812 });
  await ana.goto("/w/eldoria");
  await ana
    .getByRole("button", { name: "Dados", exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await panel(ana).getByRole("button", { name: "Mi IA", exact: true }).click();
  await expect(panel(ana).getByLabel("Tu clave")).toBeVisible();
  const wide = await ana.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(wide).toBe(false);
  await ana.context().close();
});
