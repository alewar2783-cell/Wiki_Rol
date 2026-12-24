// Prueba la herramienta sobre una COPIA del mundo de ejemplo. Uso: node kit/probar.mjs [ver] [editar]  (sin nada, las dos)
// Necesita Playwright, que ya viene con la wiki. Las copias y capturas quedan en .prueba/ (no va al repo).
import { spawn } from "node:child_process";
import fs from "node:fs";
import { chromium } from "@playwright/test";

const PUERTOS = { ver: 8781, editar: 8782 };
const partes = process.argv.length > 2 ? process.argv.slice(2) : ["ver", "editar"];
let fallas = 0;
const ok = (nombre, bien, dato = "") => {
  if (!bien) fallas++;
  console.log(bien ? "ok  " : "MAL ", nombre, dato);
};
const dormir = (ms) => new Promise((listo) => setTimeout(listo, ms));

async function probar(parte) {
  const copia = `.prueba/${parte}`;
  const url = `http://127.0.0.1:${PUERTOS[parte]}/`;
  fs.cpSync("mapas", copia, { recursive: true, filter: (f) => !f.includes("anteriores") });
  const servidor = spawn(
    process.platform === "win32" ? "python" : "python3",
    ["-B", "kit/servidor.py", "--puerto", PUERTOS[parte], "--mapas", copia, "--sin-abrir"],
    { stdio: "inherit" },
  );
  const navegador = await chromium.launch();
  try {
    for (let i = 0; i < 60; i++) {
      try {
        await fetch(url + "api/hola");
        break;
      } catch {
        await dormir(150);
      }
    }
    const p = await navegador.newPage({ viewport: { width: 1500, height: 900 } });
    const errores = [];
    p.on("pageerror", (e) => errores.push(e.message));
    p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
    await p.goto(url);
    await p.waitForFunction("window.atlas");
    const t = {
      p,
      url,
      copia,
      foto: async (n, ms = 1500) => {
        await p.waitForTimeout(ms);
        await p.screenshot({ path: `.prueba/${parte}-${n}.png` });
      },
      lee: (m) => JSON.parse(fs.readFileSync(`${copia}/${m}/receta.json`, "utf8")),
      guardado: () => p.waitForFunction("!atlas.sucio", null, { timeout: 8000 }),
      // Lleva la cámara a un punto de un mapa; `zoom` es cuántos píxeles ocupa cada unidad de ese mapa
      ir: async (m, x, y, zoom, ms = 1800) => {
        await p.evaluate(
          ([m, x, y, zoom]) => {
            const { M, cam } = window.atlas;
            const [cx, cy] = M.aMundo(m, [x, y]);
            Object.assign(cam, { x: cx, y: cy, k: zoom / M.A[m].s });
            M.alCargar();
          },
          [m, x, y, zoom],
        );
        await p.waitForTimeout(ms);
      },
      // Dónde está un lugar en la pantalla
      pos: (m, id) =>
        p.evaluate(
          ([m, id]) => {
            const { M, cam } = window.atlas;
            const l = M.lugar(m, id);
            const [x, y] = M.aMundo(m, [l.x, l.y - l.ancho * 0.2]);
            return [(x - cam.x) * cam.k + innerWidth / 2, (y - cam.y) * cam.k + innerHeight / 2];
          },
          [m, id],
        ),
    };
    await (parte === "ver" ? ver(t) : editar(t));
    const inesperados = errores.filter((e) => !(parte === "editar" && e.includes("409")));
    ok(`${parte}: sin errores en la página`, inesperados.length === 0, inesperados);
  } catch (e) {
    ok(`${parte}: se cortó`, false, e.message.slice(0, 400));
  } finally {
    await navegador.close();
    servidor.kill();
  }
}

async function ver({ p, foto, ir }) {
  const nivel = (m) => p.evaluate((m) => window.atlas.M.a[m], m);
  const ocultos = () =>
    p.evaluate(
      () =>
        window.atlas.M.vistos.filter(
          (v) => v.k === "islas" || (["lugares", "zonas"].includes(v.k) && !v.o.visto),
        ).length,
    );
  await foto("mundo");
  await ir("bosque", 1000, 750, 0.8);
  ok("al acercarse aparece la región", (await nivel("bosque")) === 1);
  await foto("region", 200);
  await ir("ciudad", 1000, 750, 0.55, 2500);
  ok("y más cerca, la ciudad", (await nivel("ciudad")) === 1);
  await foto("ciudad", 200);

  await p.click("#jugador");
  await p.waitForTimeout(600);
  ok("el jugador entra a la ciudad descubierta", (await nivel("ciudad")) === 1);
  ok("y no ve nada oculto ahí", (await ocultos()) === 0);
  await foto("jugador-ciudad", 200);
  await ir("mundo", 1000, 750, 0.55);
  ok("ni en el mundo", (await ocultos()) === 0);
  await foto("jugador-mundo", 200);
  await p.evaluate(() => (window.atlas.M.lugar("bosque", "c1").visto = false));
  await ir("ciudad", 1000, 750, 0.55, 2500);
  ok("si la ciudad no está descubierta, no entra", (await nivel("ciudad")) === 0);
  await p.evaluate(() => (window.atlas.M.lugar("bosque", "c1").visto = true));
  await p.click("#jugador");

  const peso = await p.evaluate(() =>
    window.atlas.imagen({ m: "bosque", nombres: true, jugador: false }).then((b) => b.size),
  );
  ok("guarda la imagen de un mapa", peso > 200000, `${Math.round(peso / 1000)} kB`);
}

async function editar({ p, url, copia, foto, lee, guardado, ir, pos }) {
  const v3 = (m) => lee(m).lugares.find((l) => l.id === "v3");
  await p.fill("#q", "pueblo 3");
  await p.waitForTimeout(200);
  await p.press("#q", "Enter");
  await p.waitForTimeout(2200);
  ok("buscar lleva al lugar", (await p.evaluate("atlas.sel[0]?.o.id")) === "v3");
  const nombre = p.locator("#panel input[type=text]").first();
  await nombre.fill("Prueba Tres");
  await nombre.press("Enter");
  await guardado();
  const enTodos = ["mundo", "bosque"].every((m) => v3(m).nombre === "Prueba Tres");
  ok("el nombre cambia en todos los mapas", enTodos);

  const antes = v3("mundo");
  const q = await pos("bosque", "v3");
  await p.mouse.move(...q);
  await p.mouse.down();
  await p.mouse.move(q[0] + 60, q[1] + 30, { steps: 6 });
  await p.mouse.up();
  await guardado();
  const movido = v3("mundo");
  ok("mover de cerca lo mueve de lejos", movido.x > antes.x && movido.y > antes.y);
  await p.keyboard.press("Control+z");
  await p.keyboard.press("Control+z");
  await guardado();
  ok("deshacer", v3("mundo").x === antes.x && v3("mundo").nombre === "Pueblo 3");
  await p.keyboard.press("Control+y");
  await guardado();
  ok("rehacer", v3("mundo").nombre === "Prueba Tres");
  await p.keyboard.press("Escape");

  await ir("bosque", 1000, 750, 0.8);
  const piezas = () => lee("bosque").relieve.length;
  const pasada = async () => {
    await p.mouse.move(420, 560);
    await p.mouse.down();
    await p.mouse.move(620, 640, { steps: 12 });
    await p.mouse.up();
    await guardado();
  };
  const n0 = piezas();
  await p.keyboard.press("b");
  await pasada();
  const n1 = piezas();
  ok("pincel", n1 > n0, `${n1 - n0} piezas`);
  await p.keyboard.press("e");
  await pasada();
  ok("goma", piezas() < n1, `${n1 - piezas()} piezas`);

  await p.keyboard.press("Escape");
  await p.keyboard.press("t");
  await p.click("#panel >> text=Bosque");
  await p.mouse.move(600, 330);
  await p.mouse.down();
  for (const [x, y] of [
    [660, 300],
    [730, 330],
    [740, 390],
    [670, 420],
    [605, 380],
  ])
    await p.mouse.move(x, y, { steps: 4 });
  await p.mouse.up();
  await guardado();
  const m = await p.evaluate(() =>
    Object.keys(window.atlas.M.R).find((m) => window.atlas.M.R[m].terrenos.some((t) => t.pend)),
  );
  ok("dibujar terreno", !!m, m);
  const suelo = () => fs.statSync(`${copia}/${m}/suelo.webp`).mtimeMs;
  const s0 = suelo();
  await p.click("text=Pintar el suelo");
  await p.waitForFunction(
    "[...document.querySelectorAll('#panel button')].some(b=>b.textContent==='Pintar el suelo'&&b.disabled)",
    null,
    { timeout: 90000 },
  );
  await guardado();
  ok("pintar el suelo", suelo() > s0 && !lee(m).terrenos.some((t) => t.pend));
  await foto("suelo", 1500);

  // Otra pestaña (o una persona) cambia el archivo mientras el atlas está abierto
  fs.writeFileSync(`${copia}/mundo/receta.json`, JSON.stringify({ ...lee("mundo"), otro: 1 }));
  await p.keyboard.press("Escape");
  await ir("mundo", 1000, 750, 0.6);
  await p.mouse.click(...(await pos("mundo", "c2")));
  const campo = p.locator("#panel input[type=text]").first();
  await campo.fill("X");
  await campo.press("Enter");
  await p.waitForSelector("#cartel:not([hidden])", { timeout: 5000 });
  ok("avisa si el archivo cambió por otro lado", true);
  await p.click("text=Quedarme con la mía");
  await guardado();
  ok("y respeta lo elegido", lee("mundo").lugares.find((l) => l.id === "c2").nombre === "X");

  const ajena = await fetch(url + "api/guardar", { method: "POST", body: "{}" });
  ok("otra página no puede guardar", ajena.status === 403);
  const afuera = await fetch(url + "mapas/..%2f/suelo.webp");
  ok("no se sale de la carpeta", afuera.status === 404);
}

await Promise.all(partes.map(probar));
process.exitCode = fallas ? 1 : 0;
