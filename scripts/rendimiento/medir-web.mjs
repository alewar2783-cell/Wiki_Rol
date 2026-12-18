// Medidor del navegador (F12e). Uso (desde la raíz, Git Bash), DESPUÉS de `next build` hecho con
// las variables del stack aparte (ver docs):  node scripts/rendimiento/medir-web.mjs
// Arranca `next start -p 3999` apuntando al stack APARTE (wiki-rol-perf) por variables del proceso
// (sin escribir .env*), inicia sesión como el jugador, corre Lighthouse (móvil, 4G simulada) 3 veces por
// pantalla (mediana), mide la búsqueda con Playwright y escribe resultados-web.json. Al final frena
// SOLO el proceso que arrancó (por pid).
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { assertDirEsAparte, assertEsEntornoAparte, PROJECT_ID_PERF } from "./seguridad.mjs";
import { cabecerasCookies, extraerMetricas, medianaMetricas } from "./lighthouse.mjs";
import { sesionCookies } from "./sesion.mjs";

const PUERTO = 3999;
const BASE = `http://localhost:${PUERTO}`;
const CORRIDAS = 3;

const dir = process.env.PERF_DIR ?? join(tmpdir(), "wiki-rol-perf");
const leer = (ruta) => {
  try {
    return readFileSync(ruta, "utf8");
  } catch {
    return null;
  }
};
assertDirEsAparte(dir, leer, { exigirConfig: true });
const crudo = leer(join(dir, "perf.json"));
if (crudo == null) throw new Error(`Falta ${join(dir, "perf.json")}.`);
const perf = JSON.parse(crudo);
if (!perf.worldSlug || !perf.bigPageId || !perf.password) throw new Error("perf.json incompleto.");
assertEsEntornoAparte({ apiUrl: perf.apiUrl, projectId: PROJECT_ID_PERF });

const entorno = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: perf.apiUrl,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: perf.anonKey,
  NEXT_PUBLIC_SITE_URL: BASE,
  NEXT_PUBLIC_AUTH_GOOGLE_ENABLED: "false",
  NEXT_PUBLIC_AUTH_PASSWORD_ENABLED: "true",
};

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", String(PUERTO)],
  {
    env: entorno,
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let logServer = "";
server.stdout.on("data", (d) => (logServer += d));
server.stderr.on("data", (d) => (logServer += d));
let carpeta = null;
const frenar = () => {
  if (server.exitCode == null) server.kill(); // solo el pid que arrancamos
};
process.on("exit", frenar);

async function esperarServer() {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode != null) throw new Error(`next start murió:\n${logServer}`);
    try {
      const r = await fetch(BASE + "/");
      if (r.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("next start no levantó en 60 s.");
}

function correrLighthouse(url, cookies, carpeta, n) {
  const salida = join(carpeta, `lh-${n}.json`);
  const cabeceras = join(carpeta, "cabeceras.json"); // archivo: evita problemas de comillas en Windows
  writeFileSync(cabeceras, JSON.stringify(cabecerasCookies(cookies)));
  const cmd = [
    "npx --yes lighthouse",
    `"${url}"`,
    "--only-categories=performance",
    "--output=json",
    `--output-path="${salida}"`,
    `--extra-headers="${cabeceras}"`,
    '--chrome-flags="--headless=new --no-sandbox"',
    "--quiet",
  ].join(" ");
  const r = spawnSync(cmd, { shell: true, encoding: "utf8", timeout: 240000 });
  if (r.status !== 0) throw new Error(`Lighthouse falló (${url}): ${r.stderr || r.stdout}`);
  return JSON.parse(readFileSync(salida, "utf8"));
}

try {
  await esperarServer();
  const cookies = await sesionCookies({
    baseUrl: BASE,
    email: perf.playerEmail,
    password: perf.password,
  });
  const pantallas = [
    {
      nombre: "pagina-grande",
      ruta: `/w/${perf.worldSlug}/p/${perf.bigPageId}`,
      prefijo: `/w/${perf.worldSlug}/p/`,
    },
    { nombre: "panel", ruta: "/panel", prefijo: "/panel" },
  ];
  carpeta = mkdtempSync(join(tmpdir(), "lh-"));
  const resultados = {
    aviso: "Lighthouse SIMULA la red (4G lenta) y la CPU (4× más lenta); no mide una red real.",
    pantallas: {},
  };

  for (const p of pantallas) {
    const corridas = [];
    for (let i = 1; i <= CORRIDAS; i++) {
      const informe = correrLighthouse(BASE + p.ruta, cookies, carpeta, `${p.nombre}-${i}`);
      if (
        informe.finalDisplayedUrl &&
        !new URL(informe.finalDisplayedUrl).pathname.startsWith(p.prefijo)
      ) {
        throw new Error(
          `${p.nombre}: Lighthouse terminó en ${informe.finalDisplayedUrl} (¿sesión perdida?).`,
        );
      }
      corridas.push(extraerMetricas(informe));
      console.error(`${p.nombre} #${i}: interactive ${Math.round(corridas.at(-1).interactive)} ms`);
    }
    resultados.pantallas[p.nombre] = { ruta: p.ruta, corridas, mediana: medianaMetricas(corridas) };
  }
  rmSync(carpeta, { recursive: true, force: true });

  // Comprobación de contenido + búsqueda (Playwright, mismo móvil no simulado: tiempo real en ESTA PC)
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    await ctx.addCookies(cookies);
    const page = await ctx.newPage();
    await page.goto(BASE + pantallas[0].ruta, { waitUntil: "networkidle" });
    resultados.pantallas["pagina-grande"].bloquesVisibles = await page
      .locator("article [contenteditable], article p, article li")
      .count();
    resultados.pantallas["pagina-grande"].textoPlano = (
      await page.locator("article").first().innerText()
    ).length;

    const tiempos = [];
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Escape");
      await page.keyboard.press("Control+k");
      const caja = page.getByRole("combobox");
      await caja.fill("");
      const t0 = Date.now();
      await caja.fill("dragon");
      await page.getByRole("option").first().waitFor({ timeout: 20000 });
      tiempos.push(Date.now() - t0);
    }
    resultados.busquedaAbierta = {
      msPorBusqueda: tiempos.slice(1),
      nota: "Tiempo real desde que se escribe hasta el primer resultado (la 1ª se descarta).",
    };
  } finally {
    await browser.close();
  }
  writeFileSync(join(dir, "resultados-web.json"), JSON.stringify(resultados, null, 2));
  console.log(JSON.stringify(resultados, null, 2));
} finally {
  frenar();
  if (carpeta) rmSync(carpeta, { recursive: true, force: true }); // trae cookies de sesión: se borra aunque falle
}
