#!/usr/bin/env node
// Supabase de pruebas fijo para `pnpm verificar` (project_id wiki-rol-test, puertos 563xx).
//   node scripts/verificar/entorno.mjs up      → lo levanta (si ya corre y las migraciones no cambiaron, no hace nada)
//   node scripts/verificar/entorno.mjs reset   → base limpia: migraciones + seed.sql (SOLO la de pruebas)
//   node scripts/verificar/entorno.mjs env     → imprime el JSON con URL y claves (para el build y Playwright)
//   node scripts/verificar/entorno.mjs down    → lo apaga y borra su carpeta temporal
// NUNCA toca la base del usuario (wiki-rol, 54321/54322) ni la de medición (wiki-rol-perf, 553xx).
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertEsStackPrueba, PROJECT_ID_PRUEBAS } from "./logica.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(AQUI, "..", "..");
export const DIR = process.env.VERIFICAR_DIR || path.join(os.tmpdir(), PROJECT_ID_PRUEBAS);
const API_URL = "http://127.0.0.1:56321";
const DB_CONTAINER = `supabase_db_${PROJECT_ID_PRUEBAS}`;
const PNPM = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const HASH_FILE = path.join(DIR, "migraciones.sha1");

const CONFIG_TOML = `# Config del Supabase de pruebas (pnpm verificar). Vive fuera del repo; "down" lo borra.
project_id = "${PROJECT_ID_PRUEBAS}"

[api]
enabled = true
port = 56321
schemas = ["public", "graphql_public"]
extra_search_path = ["public", "extensions"]
max_rows = 1000

[db]
port = 56322
shadow_port = 56320
health_timeout = "3m"
major_version = 17

[db.pooler]
enabled = false
port = 56329

[db.migrations]
enabled = true

[db.seed]
enabled = true
sql_paths = ["./seed.sql"]

[realtime]
enabled = true

[studio]
enabled = false

[local_smtp]
enabled = false

[storage]
enabled = true
file_size_limit = "50MiB"

[storage.s3_protocol]
enabled = false

[storage.vector]
enabled = false

[auth]
enabled = true
site_url = "http://localhost:3200"
jwt_expiry = 3600
enable_signup = true
minimum_password_length = 6

[auth.email]
enable_signup = true
enable_confirmations = false

[edge_runtime]
enabled = false

[analytics]
enabled = false
`;

// Candado: una sola corrida a la vez por stack (comparte carpeta y puerto 3200). Guarda el PID;
// si ese proceso ya no existe, el candado se ignora.
const LOCK = `${DIR}.lock`;
function vivo(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}
export function tomarLock() {
  for (let intento = 0; intento < 2; intento++) {
    try {
      fs.writeFileSync(LOCK, String(process.pid), { flag: "wx" });
      const soltar = () => {
        try {
          if (fs.readFileSync(LOCK, "utf8") === String(process.pid)) fs.unlinkSync(LOCK);
        } catch {}
      };
      process.on("exit", soltar);
      for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => process.exit(130));
      return soltar;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      const pid = Number(fs.readFileSync(LOCK, "utf8"));
      if (pid && vivo(pid)) {
        throw new Error(
          `Otra corrida de verificar está usando el stack de pruebas (PID ${pid}). Esperá a que termine.`,
        );
      }
      fs.rmSync(LOCK, { force: true }); // el dueño ya no existe
    }
  }
  throw new Error(`No pude tomar el candado ${LOCK}.`);
}

function validarDir({ exigirConfig }) {
  const nombre = path.basename(path.resolve(DIR));
  if (!nombre.startsWith(PROJECT_ID_PRUEBAS)) {
    throw new Error(`Me niego a correr: la carpeta «${DIR}» no se llama «${PROJECT_ID_PRUEBAS}…».`);
  }
  if (!exigirConfig) return;
  const ruta = path.join(DIR, "supabase", "config.toml");
  const txt = fs.existsSync(ruta) ? fs.readFileSync(ruta, "utf8") : "";
  const id = /^\s*project_id\s*=\s*"([^"]*)"/m.exec(txt)?.[1] ?? null;
  assertEsStackPrueba({ apiUrl: API_URL, projectId: id });
}

function cli(args, opts = {}) {
  validarDir({ exigirConfig: true });
  return spawnSync(PNPM, ["exec", "supabase", ...args, "--workdir", `"${DIR}"`], {
    cwd: REPO,
    encoding: "utf8",
    shell: process.platform === "win32",
    ...opts,
  });
}

function hashMigraciones() {
  const h = createHash("sha1");
  for (const f of ["migrations", "seed.sql"]) {
    const ruta = path.join(REPO, "supabase", f);
    const archivos = fs.statSync(ruta).isDirectory()
      ? fs
          .readdirSync(ruta)
          .sort()
          .map((n) => path.join(ruta, n))
      : [ruta];
    for (const a of archivos) h.update(path.relative(REPO, a) + fs.readFileSync(a));
  }
  return h.digest("hex");
}

function copiarFuentes() {
  fs.rmSync(path.join(DIR, "supabase", "migrations"), { recursive: true, force: true });
  fs.cpSync(path.join(REPO, "supabase", "migrations"), path.join(DIR, "supabase", "migrations"), {
    recursive: true,
  });
  fs.copyFileSync(path.join(REPO, "supabase", "seed.sql"), path.join(DIR, "supabase", "seed.sql"));
  copiarTests();
}

// Los tests pgTAP se leen de la carpeta del stack (--workdir): siempre se copian frescos
function copiarTests() {
  fs.rmSync(path.join(DIR, "supabase", "tests"), { recursive: true, force: true });
  fs.cpSync(path.join(REPO, "supabase", "tests"), path.join(DIR, "supabase", "tests"), {
    recursive: true,
  });
}

function dockerCorriendo() {
  const r = spawnSync("docker", ["ps", "--filter", `name=^${DB_CONTAINER}$`, "-q"], {
    encoding: "utf8",
  });
  if (r.status !== 0) {
    throw new Error("Docker no responde: abrí Docker Desktop y esperá a que arranque.");
  }
  return r.stdout.trim() !== "";
}

export function info() {
  const st = cli(["status", "-o", "json"]);
  if (st.status !== 0) throw new Error(`supabase status falló: ${st.stderr}`);
  const json = JSON.parse(st.stdout.slice(st.stdout.indexOf("{")));
  assertEsStackPrueba({ apiUrl: json.API_URL, projectId: PROJECT_ID_PRUEBAS });
  return {
    apiUrl: json.API_URL,
    publishableKey: json.PUBLISHABLE_KEY || json.ANON_KEY,
    dbUrl: json.DB_URL,
  };
}

export function reset() {
  const r = cli(["db", "reset"], {
    stdio: "inherit",
    encoding: undefined,
  });
  if (r.status !== 0) throw new Error("supabase db reset falló (ver arriba).");
  fs.writeFileSync(HASH_FILE, hashMigraciones());
}

export function up() {
  validarDir({ exigirConfig: false });
  fs.mkdirSync(path.join(DIR, "supabase"), { recursive: true });
  fs.writeFileSync(path.join(DIR, "supabase", "config.toml"), CONFIG_TOML);
  validarDir({ exigirConfig: true });
  const nuevo = hashMigraciones();
  const previo = fs.existsSync(HASH_FILE) ? fs.readFileSync(HASH_FILE, "utf8") : "";
  const corre = dockerCorriendo();
  if (corre && previo === nuevo) {
    copiarTests();
    return info();
  }
  copiarFuentes();
  if (corre) {
    console.log("Las migraciones cambiaron: reinicio la base de pruebas…");
    reset();
  } else {
    console.log(`Levantando ${PROJECT_ID_PRUEBAS} (la primera vez tarda unos minutos)…`);
    const r = cli(["start"], { stdio: "inherit", encoding: undefined });
    if (r.status !== 0) throw new Error("supabase start falló (ver arriba).");
    fs.writeFileSync(HASH_FILE, nuevo);
  }
  return info();
}

export function down() {
  validarDir({ exigirConfig: true });
  cli(["stop", "--no-backup"], { stdio: "inherit", encoding: undefined });
  fs.rmSync(DIR, { recursive: true, force: true });
  console.log("Stack de pruebas apagado y carpeta temporal borrada.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2];
  const acciones = {
    up: () => console.log(JSON.stringify(up(), null, 2)),
    reset: () => reset(),
    env: () => console.log(JSON.stringify(info(), null, 2)),
    down: () => down(),
  };
  if (!acciones[cmd]) {
    console.error("Uso: node scripts/verificar/entorno.mjs <up|reset|env|down>");
    process.exit(2);
  }
  try {
    tomarLock();
    acciones[cmd]();
  } catch (e) {
    console.error(`✗ ${e.message}`);
    process.exit(1);
  }
}
