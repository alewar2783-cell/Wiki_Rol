#!/usr/bin/env node
// Rehace la guía «Mi IA» en PDF (public/guia-mi-ia.pdf), con capturas de la app en el mundo inventado del seed.
//   node scripts/guia-ia/hacer.mjs http://localhost:3300
// La app tiene que apuntar a una base local con el seed y la entrada de IA encendida (docs/PRUEBA-IA.md). La IA es simulada.
// Los textos dicen lo mismo que la página /conectar-ia (src/i18n/agents.ts): si cambia uno, cambiar el otro.
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const app = process.argv[2] ?? "http://localhost:3300";
if (new URL(app).hostname !== "localhost")
  throw new Error("Solo con una app local: usa datos inventados.");
const root = path.resolve(import.meta.dirname, "../..");
const VESNA = "e1d00000-0000-4000-8000-000000000115";

const ANSWERS = {
  "¿Quién es Vesna?": `[[Vesna|${VESNA}]] es la **capitana de la guardia** de Puerto Niebla. La guardia la manda desde la torre del faro.\n\n- Tu personaje la vio salir de la cueva de noche, con un mapa del puerto.`,
  "Anotá en mi ficha que le debo un favor a Vesna":
    "Te dejé propuesta una nota en tu ficha: «Le debo un favor a Vesna». Todavía no cambió nada: revisala y aprobala vos.",
};

async function fakeAi(route) {
  const request = route.request();
  if (request.method() === "GET") {
    return route.fulfill({
      json: {
        models: [
          { name: "models/gemini-flash-latest", supportedGenerationMethods: ["generateContent"] },
        ],
      },
    });
  }
  const { contents } = request.postDataJSON();
  const last = contents.at(-1).parts[0];
  const question = contents.findLast((turn) => turn.parts[0].text && turn.role === "user").parts[0]
    .text;
  const part = last.functionResponse
    ? { text: ANSWERS[question] }
    : question.startsWith("Anotá")
      ? {
          functionCall: {
            name: "proponer_en_mi_ficha",
            args: {
              resumen: "Una nota: le debo un favor a Vesna",
              notas: [{ titulo: "Favor pendiente", texto: "Le debo un favor a Vesna." }],
            },
          },
        }
      : { functionCall: { name: "buscar", args: { texto: "Vesna" } } };
  return route.fulfill({ json: { candidates: [{ content: { role: "model", parts: [part] } }] } });
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 760 },
  deviceScaleFactor: 2,
});
const page = await context.newPage();
page.setDefaultTimeout(20_000);
await page.route("https://generativelanguage.googleapis.com/**", fakeAi);
const shots = {};
const take = async (name, target, options = {}) => {
  // El aviso de desarrollo de Next no va en la guía
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });
  shots[name] = `data:image/png;base64,${(await target.screenshot(options)).toString("base64")}`;
};

/** Un recuadro amarillo con número sobre lo que hay que tocar. */
const mark = async (target, number) => {
  const box = await target.boundingBox();
  await page.evaluate(
    ([{ x, y, width, height }, label]) => {
      const frame = document.createElement("div");
      frame.className = "guia-marca";
      frame.style.cssText = `position:fixed;z-index:99999;pointer-events:none;left:${x - 4}px;top:${y - 4}px;width:${width + 8}px;height:${height + 8}px;border:3px solid #fcc83a;border-radius:8px`;
      const dot = document.createElement("div");
      dot.textContent = label;
      dot.style.cssText =
        "position:absolute;left:-12px;top:-14px;width:24px;height:24px;border-radius:50%;background:#fcc83a;color:#222;font:bold 14px/24px sans-serif;text-align:center";
      frame.append(dot);
      document.body.append(frame);
    },
    [box, String(number)],
  );
};
const unmark = () =>
  page.evaluate(() => document.querySelectorAll(".guia-marca").forEach((one) => one.remove()));

await page.goto(app);
await page.getByLabel("Email").fill("ana@wiki.local");
await page.getByLabel("Contraseña").fill("wiki-local-1234"); // solo existe en la base local (supabase/seed.sql)
await page.getByRole("button", { name: "Entrar", exact: true }).click();
await page.waitForURL("**/panel");
await page.goto(`${app}/w/eldoria/p/${VESNA}`);
const dock = page.getByRole("complementary", { name: "Dados", exact: true });
await dock.getByRole("button", { name: "Mi IA", exact: true }).click();
await dock.getByLabel("Tu clave").waitFor();
await mark(dock.getByRole("button", { name: "Mi IA", exact: true }), 1);
await take("where", page);
await unmark();
await dock.getByLabel("Tu clave").fill("clave-inventada-para-la-guia-1234567");
await mark(dock.getByRole("link", { name: "Sacar mi clave gratis en Google" }), 2);
await mark(dock.getByLabel("Tu clave"), 3);
await take("key", dock);
await unmark();
await dock.getByRole("button", { name: "Seguir", exact: true }).click();
await dock.getByRole("button", { name: "Permitir", exact: true }).waitFor();
await mark(dock.getByRole("button", { name: "Permitir", exact: true }), 4);
const side = await dock.boundingBox();
await take("allow", page, { clip: { ...side, height: 400 } });
await unmark();
await dock.getByRole("button", { name: "Permitir", exact: true }).click();
const ask = async (question, wait) => {
  await dock.getByLabel("Tu pregunta").fill(question);
  await dock.getByLabel("Tu pregunta").press("Enter");
  await wait.waitFor();
};
await ask("¿Quién es Vesna?", dock.getByText("Tu personaje la vio"));
await ask(
  "Anotá en mi ficha que le debo un favor a Vesna",
  dock.getByRole("link", { name: "Revisar la propuesta" }),
);
await take("chat", dock);
await dock.getByRole("link", { name: "Revisar la propuesta" }).click();
const proposal = page.getByText("Una nota: le debo un favor a Vesna").first();
await proposal.waitFor();
// Solo la propuesta de recién, aunque haya otras de antes
const main = await page.locator("main").first().boundingBox();
const approve = await page
  .getByRole("button", { name: "Aprobar lo marcado" })
  .first()
  .boundingBox();
await take("review", page, { clip: { ...main, height: approve.y + approve.height + 14 - main.y } });
await dock.getByText("Opciones", { exact: true }).click();
page.once("dialog", (dialog) => dialog.accept());
await dock.getByRole("button", { name: "Borrar mi clave y la charla" }).click();
await dock.getByLabel("Tu clave").waitFor();

let html = readFileSync(path.join(import.meta.dirname, "guia.html"), "utf8");
for (const [name, data] of Object.entries(shots)) html = html.replaceAll(`{{${name}}}`, data);
const sheet = await browser.newPage();
await sheet.setContent(html, { waitUntil: "load" });
await sheet.pdf({
  path: path.join(root, "public/guia-mi-ia.pdf"),
  format: "A4",
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: "<span></span>",
  footerTemplate:
    '<div style="width:100%;text-align:center;font:8px sans-serif;color:#555"><span class="pageNumber"></span> de <span class="totalPages"></span></div>',
  margin: { top: "14mm", bottom: "16mm", left: "15mm", right: "15mm" },
});
await browser.close();
console.log("Listo: public/guia-mi-ia.pdf");
