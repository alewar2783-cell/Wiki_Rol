#!/usr/bin/env node
// F12e — Entorno aparte para medir rendimiento.
//   node scripts/rendimiento/entorno.mjs up      → levanta un Supabase aparte (wiki-rol-perf, puertos 553xx)
//   node scripts/rendimiento/entorno.mjs seed    → crea usuarios y carga el mundo grande
//   node scripts/rendimiento/entorno.mjs estado  → lista contenedores y conteos
//   node scripts/rendimiento/entorno.mjs down    → borra contenedores, volúmenes y la carpeta temporal
// NUNCA toca el Supabase del usuario (project_id wiki-rol, puertos 54321/54322).
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertDirEsAparte,
  assertEsEntornoAparte,
  leerProjectId,
  PROJECT_ID_PERF,
} from "./seguridad.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(AQUI, "..", "..");
const DIR = process.env.PERF_DIR || path.join(os.tmpdir(), "wiki-rol-perf");
const PERF_JSON = path.join(DIR, "perf.json");
const API_URL = "http://127.0.0.1:55321";
const DB_CONTAINER = `supabase_db_${PROJECT_ID_PERF}`;
const PNPM = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
function leerTexto(ruta) {
  try {
    return fs.readFileSync(ruta, "utf8");
  } catch {
    return null;
  }
}
// Valida la carpeta y el project_id REAL de su config.toml antes de tocar nada
function validarDir({ exigirConfig }) {
  assertDirEsAparte(DIR, leerTexto, { exigirConfig });
  const projectId = leerProjectId(leerTexto(path.join(DIR, "supabase", "config.toml")));
  if (exigirConfig) assertEsEntornoAparte({ apiUrl: API_URL, projectId });
}

const ENV_DOCKER = { ...process.env, MSYS_NO_PATHCONV: "1" };

const CONFIG_TOML = `# Config del Supabase aparte para medir rendimiento. Vive fuera del repo; se borra con "down".
project_id = "${PROJECT_ID_PERF}"

[api]
enabled = true
port = 55321
schemas = ["public", "graphql_public"]
extra_search_path = ["public", "extensions"]
max_rows = 1000

[db]
port = 55322
shadow_port = 55320
health_timeout = "3m"
major_version = 17

[db.pooler]
enabled = false
port = 55329

[db.migrations]
enabled = true

[db.seed]
enabled = false

[realtime]
enabled = false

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
site_url = "http://localhost:3000"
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

function cli(args, opts = {}) {
  validarDir({ exigirConfig: true });
  return spawnSync(PNPM, ["exec", "supabase", ...args, "--workdir", `"${DIR}"`], {
    cwd: REPO,
    encoding: "utf8",
    shell: process.platform === "win32",
    ...opts,
  });
}

function leerPerf() {
  if (!fs.existsSync(PERF_JSON)) throw new Error(`No hay ${PERF_JSON}: corré «up» primero.`);
  validarDir({ exigirConfig: true });
  const perf = JSON.parse(fs.readFileSync(PERF_JSON, "utf8"));
  assertEsEntornoAparte({ apiUrl: perf.apiUrl, projectId: PROJECT_ID_PERF });
  if (perf.dbContainer !== DB_CONTAINER) {
    throw new Error(
      `perf.json apunta al contenedor «${perf.dbContainer}»; tiene que ser «${DB_CONTAINER}».`,
    );
  }
  if (path.resolve(perf.workdir ?? "") !== path.resolve(DIR)) {
    throw new Error(`perf.json tiene otro workdir («${perf.workdir}») que ${DIR}.`);
  }
  return perf;
}

function guardarPerf(datos) {
  const previo = fs.existsSync(PERF_JSON) ? JSON.parse(fs.readFileSync(PERF_JSON, "utf8")) : {};
  fs.writeFileSync(PERF_JSON, JSON.stringify({ ...previo, ...datos }, null, 2));
}

function psql(sqlOStdin, { extraArgs = [], stdinFile } = {}) {
  const args = [
    "exec",
    "-i",
    DB_CONTAINER,
    "psql",
    "-U",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    ...extraArgs,
  ];
  if (!stdinFile) args.push("-At", "-c", sqlOStdin);
  const r = spawnSync("docker", args, {
    env: ENV_DOCKER,
    encoding: "utf8",
    maxBuffer: 1 << 28,
    input: stdinFile ? fs.readFileSync(stdinFile) : undefined,
  });
  return r;
}

function consulta(sql) {
  const r = psql(sql);
  if (r.status !== 0) throw new Error(`psql falló: ${r.stderr}`);
  return r.stdout.trim();
}

function contenedoresPerf() {
  const r = spawnSync(
    "docker",
    [
      "ps",
      "-a",
      "--filter",
      `name=${PROJECT_ID_PERF}`,
      "--format",
      "{{.Names}}\t{{.ID}}\t{{.Status}}",
    ],
    {
      encoding: "utf8",
    },
  );
  return r.stdout.trim().split("\n").filter(Boolean);
}

async function up() {
  validarDir({ exigirConfig: false });
  const t0 = Date.now();
  fs.mkdirSync(path.join(DIR, "supabase"), { recursive: true });
  fs.writeFileSync(path.join(DIR, "supabase", "config.toml"), CONFIG_TOML);
  validarDir({ exigirConfig: true });
  fs.cpSync(path.join(REPO, "supabase", "migrations"), path.join(DIR, "supabase", "migrations"), {
    recursive: true,
  });
  console.log(`Carpeta temporal: ${DIR}\nLevantando ${PROJECT_ID_PERF} (migraciones reales)…`);
  const r = cli(["start"], { stdio: "inherit", encoding: undefined });
  if (r.status !== 0) throw new Error("supabase start falló (ver arriba).");
  const st = cli(["status", "-o", "json"]);
  if (st.status !== 0) throw new Error(`supabase status falló: ${st.stderr}`);
  const json = JSON.parse(st.stdout.slice(st.stdout.indexOf("{")));
  const apiUrl = json.API_URL || API_URL;
  assertEsEntornoAparte({ apiUrl, projectId: PROJECT_ID_PERF });
  guardarPerf({
    apiUrl,
    dbContainer: DB_CONTAINER,
    anonKey: json.ANON_KEY,
    serviceKey: json.SERVICE_ROLE_KEY,
    workdir: DIR,
  });
  console.log(`Listo en ${Math.round((Date.now() - t0) / 1000)} s. perf.json en ${PERF_JSON}`);
}

async function adminCrearUsuario(perf, email, password, nombre) {
  const h = {
    apikey: perf.serviceKey,
    Authorization: `Bearer ${perf.serviceKey}`,
    "Content-Type": "application/json",
  };
  const res = await fetch(`${perf.apiUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: h,
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: nombre },
    }),
  });
  if (res.ok) return (await res.json()).id;
  const cuerpo = await res.text();
  if (!/already|exists|registered/i.test(cuerpo)) {
    throw new Error(`No pude crear a ${email}: ${res.status} ${cuerpo}`);
  }
  // Ya existía: buscarlo y fijarle la contraseña de esta corrida
  const lista = await (
    await fetch(`${perf.apiUrl}/auth/v1/admin/users?per_page=200`, { headers: h })
  ).json();
  const u = (lista.users ?? []).find((x) => x.email === email);
  if (!u) throw new Error(`No pude crear ni encontrar a ${email}: ${res.status}`);
  const put = await fetch(`${perf.apiUrl}/auth/v1/admin/users/${u.id}`, {
    method: "PUT",
    headers: h,
    body: JSON.stringify({ password }),
  });
  if (!put.ok)
    throw new Error(`No pude fijar la contraseña de ${email}: ${put.status} ${await put.text()}`);
  return u.id;
}

async function seed() {
  const perf = leerPerf();
  const t0 = Date.now();
  const password = randomBytes(12).toString("base64url");
  const gmId = await adminCrearUsuario(perf, "gm@perf.local", password, "GM Perf");
  const playerId = await adminCrearUsuario(perf, "jugador@perf.local", password, "Jugador Perf");
  console.log("Usuarios listos. Cargando el mundo grande (puede tardar unos minutos)…");
  const sqlFile = path.join(AQUI, "mundo-grande.sql");
  const r = await new Promise((resolve) => {
    const p = spawn(
      "docker",
      [
        "exec",
        "-i",
        perf.dbContainer,
        "psql",
        "-U",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-v",
        `gm_id=${gmId}`,
        "-v",
        `player_id=${playerId}`,
      ],
      { env: ENV_DOCKER, stdio: ["pipe", "inherit", "inherit"] },
    );
    fs.createReadStream(sqlFile).pipe(p.stdin);
    p.on("close", resolve);
  });
  if (r !== 0) throw new Error("La carga del SQL falló (ver arriba).");

  const ids =
    consulta(`select w.id || '|' || p.id from public.worlds w join public.pages p on p.world_id = w.id
                        where w.slug = 'rendimiento' and p.title = 'Página grande'`).split("|");
  guardarPerf({
    gmEmail: "gm@perf.local",
    playerEmail: "jugador@perf.local",
    password,
    gmId,
    playerId,
    worldId: ids[0],
    worldSlug: "rendimiento",
    bigPageId: ids[1],
  });

  const conteos = await contar(leerPerf());
  console.log(`Seed listo en ${Math.round((Date.now() - t0) / 1000)} s.`);
  console.table(conteos);
}

async function contar(perf) {
  const c =
    consulta(`select (select count(*) from public.pages where world_id = '${perf.worldId ?? "00000000-0000-0000-0000-000000000000"}')
    || '|' || (select count(*) from public.blocks) || '|' || (select count(*) from public.block_search)
    || '|' || (select count(*) from public.links)
    || '|' || (select count(*) from public.pages where eff_visibility = 'all')
    || '|' || (select count(*) from public.blocks where page_id = '${perf.bigPageId ?? "00000000-0000-0000-0000-000000000000"}')`).split(
      "|",
    );
  const out = {
    paginas: +c[0],
    bloques: +c[1],
    block_search: +c[2],
    enlaces: +c[3],
    paginas_eff_all: +c[4],
    bloques_pagina_grande: +c[5],
  };
  // Lo que ve el jugador de verdad (PostgREST + RLS)
  if (perf.password) {
    const tok = await fetch(`${perf.apiUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: perf.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email: perf.playerEmail, password: perf.password }),
    }).then((r) => r.json());
    const res = await fetch(`${perf.apiUrl}/rest/v1/pages?select=id&limit=1`, {
      method: "HEAD",
      headers: {
        apikey: perf.anonKey,
        Authorization: `Bearer ${tok.access_token}`,
        Prefer: "count=exact",
      },
    });
    out.paginas_visibles_al_jugador = Number(
      (res.headers.get("content-range") ?? "").split("/")[1],
    );
  }
  return out;
}

async function estado() {
  validarDir({ exigirConfig: false });
  console.log(contenedoresPerf().join("\n") || "(sin contenedores wiki-rol-perf)");
  if (fs.existsSync(PERF_JSON)) {
    const perf = leerPerf();
    console.log(`perf.json: ${PERF_JSON}`);
    try {
      console.table(await contar(perf));
    } catch (e) {
      console.log(`(sin conteos: ${e.message})`);
    }
  }
}

async function down() {
  validarDir({ exigirConfig: true }); // sin config.toml válido no se para ni se borra nada
  cli(["stop", "--no-backup"], { stdio: "inherit", encoding: undefined });
  // Por si el CLI dejó algo: borrar solo lo que lleva exactamente el sufijo del entorno aparte
  const sobras = spawnSync("docker", ["ps", "-a", "-q", "--filter", `name=_${PROJECT_ID_PERF}$`], {
    encoding: "utf8",
  })
    .stdout.trim()
    .split("\n")
    .filter(Boolean);
  if (sobras.length) spawnSync("docker", ["rm", "-f", ...sobras], { stdio: "inherit" });
  const vols = spawnSync(
    "docker",
    ["volume", "ls", "-q", "--filter", `name=_${PROJECT_ID_PERF}$`],
    { encoding: "utf8" },
  )
    .stdout.trim()
    .split("\n")
    .filter(Boolean);
  if (vols.length) spawnSync("docker", ["volume", "rm", "-f", ...vols], { stdio: "inherit" });
  fs.rmSync(DIR, { recursive: true, force: true });
  const quedan = contenedoresPerf();
  if (quedan.length) throw new Error(`Quedaron contenedores: ${quedan.join(", ")}`);
  console.log(
    "Entorno aparte borrado: cero contenedores wiki-rol-perf y carpeta temporal eliminada.",
  );
}

const comandos = { up, seed, estado, down };
const cmd = process.argv[2];
if (!comandos[cmd]) {
  console.error("Uso: node scripts/rendimiento/entorno.mjs <up|seed|estado|down>");
  process.exit(2);
}
comandos[cmd]().catch((e) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
