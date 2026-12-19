#!/usr/bin/env node
// `pnpm verificar` — corre todas las pruebas locales contra un Supabase de pruebas aparte.
//   pnpm verificar                  → todo; e2e = canario + specs modificados (todos si el cambio es transversal)
//   pnpm verificar --e2e minis,fog  → e2e a elección
//   pnpm verificar --sin-e2e        → sin navegador (formato, lint, tipos, tests, build, pgTAP)
//   pnpm verificar:bajar            → apaga el Supabase de pruebas
// NUNCA usa la base del usuario (54321/54322) ni la de medición (553xx).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertEsStackPrueba, elegirE2e, PROJECT_ID_PRUEBAS, resumen } from "./logica.mjs";
import {
  DIR as DIR_STACK,
  reset as resetearStack,
  tomarLock,
  up as levantarStack,
} from "./entorno.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const LOGS = path.join(REPO, "verificar-logs");
const PNPM = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const PUERTO_APP = 3200;

const args = process.argv.slice(2);
const sinE2e = args.includes("--sin-e2e");
const i = args.indexOf("--e2e");
const forzados = i >= 0 ? (args[i + 1] ?? "").split(",").filter(Boolean) : undefined;

function fallar(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

// Guarda: si alguien apuntó la app a otra base por variables de entorno, no seguimos.
for (const v of ["NEXT_PUBLIC_SUPABASE_URL"]) {
  if (process.env[v]) {
    try {
      assertEsStackPrueba({ apiUrl: process.env[v], projectId: PROJECT_ID_PRUEBAS });
    } catch (e) {
      fallar(`${v} apunta a «${process.env[v]}». ${e.message}`);
    }
  }
}

try {
  tomarLock();
} catch (e) {
  fallar(e.message);
}
fs.rmSync(LOGS, { recursive: true, force: true });
fs.mkdirSync(LOGS, { recursive: true });

// Corre un comando, guarda su salida en verificar-logs/<nombre>.log
function paso(nombre, cmd, cmdArgs, env = {}) {
  const t0 = Date.now();
  console.log(`… ${nombre}`);
  return new Promise((resolve) => {
    const log = fs.createWriteStream(path.join(LOGS, `${nombre}.log`));
    const p = spawn(cmd, cmdArgs, {
      cwd: REPO,
      env: { ...process.env, ...env },
      shell: process.platform === "win32",
    });
    p.stdout.pipe(log, { end: false });
    p.stderr.pipe(log, { end: false });
    p.on("error", (e) => log.write(`${e.message}\n`));
    p.on("close", (code) => {
      log.end();
      const r = { nombre, ok: code === 0, ms: Date.now() - t0 };
      console.log(`${r.ok ? "✓" : "✗"} ${nombre} (${(r.ms / 1000).toFixed(1)} s)`);
      resolve(r);
    });
  });
}

// Un paso hecho en este mismo proceso (el stack): lo mismo, pero con una función.
async function pasoFn(nombre, fn) {
  const t0 = Date.now();
  console.log(`… ${nombre}`);
  try {
    const valor = await fn();
    console.log(`✓ ${nombre} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    return { nombre, ok: true, ms: Date.now() - t0, valor };
  } catch (e) {
    fs.writeFileSync(path.join(LOGS, `${nombre}.log`), `${e.message}\n`);
    console.log(`✗ ${nombre}`);
    return { nombre, ok: false, ms: Date.now() - t0 };
  }
}

const omitido = (nombre) => ({ nombre, ok: false, ms: 0, omitido: true });

function archivosCambiados() {
  const git = (a) => spawnSync("git", a, { cwd: REPO, encoding: "utf8" });
  const dif = git(["diff", "--name-only", "--merge-base", "origin/main"]);
  if (dif.status !== 0) {
    console.log("(no pude comparar con origin/main: corro solo el canario)");
    return [];
  }
  const nuevos = git(["ls-files", "-o", "--exclude-standard"]);
  return [...dif.stdout.split("\n"), ...nuevos.stdout.split("\n")].filter(Boolean);
}

const t0 = Date.now();
const specs = fs
  .readdirSync(path.join(REPO, "e2e"))
  .filter((f) => f.endsWith(".spec.ts"))
  .map((f) => f.replace(/\.spec\.ts$/, ""));
let eleccion;
try {
  eleccion = elegirE2e({ cambiados: archivosCambiados(), specs, forzados });
} catch (e) {
  fallar(e.message);
}
console.log(
  `e2e: ${sinE2e ? "(omitidos)" : eleccion.specs === "todos" ? "todos" : eleccion.specs.join(", ")} — ${eleccion.motivo}\n`,
);

// 1) En paralelo: lo que no necesita la base + levantar el stack de pruebas
const [formato, lint, tests, tipos, stack] = await Promise.all([
  paso("formato", PNPM, ["format:check"]),
  paso("lint", PNPM, ["lint"]),
  paso("tests", PNPM, ["test"]),
  paso("tipos", PNPM, ["typecheck"]),
  pasoFn("stack de pruebas", () => levantarStack()),
]);

const pasos = [formato, lint, tipos, tests, { ...stack, valor: undefined }];
let build = omitido("build");
let pgtap = omitido("pgTAP");
let e2e = omitido("e2e");

if (stack.ok) {
  const { apiUrl, publishableKey } = stack.valor;
  // Segunda guarda, con lo que realmente devolvió el CLI
  assertEsStackPrueba({ apiUrl, projectId: PROJECT_ID_PRUEBAS });
  const envApp = {
    NEXT_PUBLIC_SUPABASE_URL: apiUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
    NEXT_PUBLIC_SITE_URL: `http://localhost:${PUERTO_APP}`,
    NEXT_PUBLIC_AUTH_GOOGLE_ENABLED: "false",
    NEXT_PUBLIC_AUTH_PASSWORD_ENABLED: "true",
  };
  // 2) build (lleva la URL del stack incrustada) en paralelo con pgTAP (usa la base, no el procesador)
  [build, pgtap] = await Promise.all([
    paso("build", PNPM, ["build"], envApp),
    paso("pgTAP", PNPM, ["exec", "supabase", "test", "db", "--workdir", `"${DIR_STACK}"`]),
  ]);
  // 3) e2e: base limpia + app compilada en su propio puerto
  if (!sinE2e && build.ok) {
    const limpia = await pasoFn("reset base de pruebas", () => resetearStack());
    pasos.push(build, pgtap, limpia);
    if (limpia.ok) {
      const lista = eleccion.specs === "todos" ? [] : eleccion.specs.map((s) => `e2e/${s}.spec.ts`);
      e2e = await paso("e2e", PNPM, ["exec", "playwright", "test", ...lista], {
        ...envApp,
        E2E_APP_COMPILADA: "1",
        E2E_PUERTO: String(PUERTO_APP),
      });
    }
    pasos.push(e2e);
  } else {
    pasos.push(build, pgtap, ...(sinE2e ? [] : [omitido("e2e")]));
  }
} else {
  pasos.push(omitido("build"), omitido("pgTAP"), ...(sinE2e ? [] : [omitido("e2e")]));
}

const r = resumen(pasos);
console.log(`\n=== Resumen (${((Date.now() - t0) / 60000).toFixed(1)} min) ===\n${r.texto}`);
for (const p of pasos.filter((x) => !x.ok && !x.omitido)) {
  const ruta = path.join(LOGS, `${p.nombre}.log`);
  if (!fs.existsSync(ruta)) continue;
  const cola = fs.readFileSync(ruta, "utf8").trim().split("\n").slice(-25).join("\n");
  console.log(`\n--- ${p.nombre} (log completo: ${path.relative(REPO, ruta)}) ---\n${cola}`);
}
process.exit(r.ok ? 0 : 1);
