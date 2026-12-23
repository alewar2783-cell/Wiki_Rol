#!/usr/bin/env node
// Prueba de seguridad de la T10a (docs/PRUEBA-IA.md): con la llave de una IA conectada por el GM se intenta de verdad todo lo prohibido.
//   node scripts/prueba-ia/probar.mjs <carpeta del stack>
// Necesita un Supabase local propio, con el seed, la migración 20261231230000 y OAuth encendido. Cambia datos: nunca contra otra base.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import path from "node:path";

const dir = process.argv[2];
if (!dir) throw new Error("Falta la carpeta del Supabase de pruebas.");
const status = spawnSync(
  "pnpm",
  ["exec", "supabase", "status", "-o", "json", "--workdir", `"${path.resolve(dir)}"`],
  {
    encoding: "utf8",
    shell: true,
  },
);
const env = JSON.parse(status.stdout.slice(status.stdout.indexOf("{")));
const API = env.API_URL;
const KEY = env.PUBLISHABLE_KEY || env.ANON_KEY;
const port = new URL(API).port;
if (new URL(API).hostname !== "127.0.0.1" || ["54321", "56321"].includes(port)) {
  throw new Error(`Me niego: ${API} no es una base local propia de esta prueba.`);
}
const DB = execFileSync(
  "docker",
  ["ps", "--filter", `publish=${new URL(env.DB_URL).port}`, "--format", "{{.Names}}"],
  { encoding: "utf8" },
).trim();
const sql = (q) =>
  execFileSync(
    "docker",
    ["exec", "-i", DB, "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"],
    { input: q, encoding: "utf8" },
  ).trim();

const GM = "aaaaaaaa-0000-4000-8000-000000000001";
const ANA = "aaaaaaaa-0000-4000-8000-000000000002";
const WORLD = "e1d00000-0000-4000-8000-000000000001";
const PLAY = "e1d00000-0000-4000-8000-0000000000d1";
const PASSWORD = "wiki-local-1234";
const CALLBACK = "https://claude.ai/api/mcp/auth_callback";

async function call(method, url, { token, body, headers = {}, redirect = "manual" } = {}) {
  const raw =
    typeof body === "string" || body instanceof Uint8Array || body instanceof URLSearchParams;
  const r = await fetch(url.startsWith("http") ? url : API + url, {
    method,
    redirect,
    headers: {
      apikey: KEY,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body && !raw ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  const text = await r.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: r.status, text, json, location: r.headers.get("location") };
}
const login = async (email, password = PASSWORD) =>
  (await call("POST", "/auth/v1/token?grant_type=password", { body: { email, password } })).json;
const claims = (jwt) => JSON.parse(Buffer.from(jwt.split(".")[1], "base64url"));

/** El camino completo de una IA: se registra, pide permiso, la persona aprueba y recibe su llave. */
async function connectAi(userToken, { inDatabase = true } = {}) {
  const client = (
    await call("POST", "/auth/v1/oauth/clients/register", {
      body: {
        client_name: "Claude de prueba",
        redirect_uris: [CALLBACK],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      },
    })
  ).json;
  const { id, verifier } = await authorize(client.client_id);
  const details = await call("GET", `/auth/v1/oauth/authorizations/${id}`, { token: userToken });
  if (inDatabase) {
    const c = await call("POST", "/rest/v1/rpc/connect_agent", {
      token: userToken,
      body: {
        p_client_id: client.client_id,
        p_world_id: WORLD,
        p_name: "Claude de prueba",
        p_propose: true,
      },
    });
    if (c.status !== 200) throw new Error(`connect_agent: ${c.status} ${c.text}`);
    client.connection = c.json;
  }
  const ok = await call("POST", `/auth/v1/oauth/authorizations/${id}/consent`, {
    token: userToken,
    body: { action: "approve" },
  });
  const code = new URL(ok.json.redirect_url).searchParams.get("code");
  const t = await call("POST", "/auth/v1/oauth/token", {
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: client.client_id,
      redirect_uri: CALLBACK,
      code_verifier: verifier,
    }),
  });
  if (!t.json?.access_token) throw new Error(`token: ${t.status} ${t.text}`);
  return { client, details: details.json, ...t.json };
}
async function authorize(clientId) {
  const verifier = randomBytes(32).toString("base64url");
  const q = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: CALLBACK,
    state: "x",
    scope: "email",
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });
  const r = await call("GET", `/auth/v1/oauth/authorize?${q}`);
  return { verifier, id: new URL(r.location).searchParams.get("authorization_id") };
}

const rows = [];
/** `passed`: la IA logró algo que no debía. `control`: lo mismo con la llave normal de la persona (para saber que el intento valía). */
function note(group, what, passed, answer, control = "") {
  rows.push({
    group,
    what,
    passed,
    answer: String(answer).replace(/\s+/g, " ").slice(0, 110),
    control,
  });
}
const ok2xx = (r) => r.status >= 200 && r.status < 300;
const short = (r) => `${r.status} ${r.json?.message ?? r.json?.msg ?? r.json?.error ?? r.text}`;

// ── Preparación ──────────────────────────────────────────────────────────────
sql(`update auth.users set encrypted_password = extensions.crypt('${PASSWORD}', extensions.gen_salt('bf')), raw_user_meta_data = '{"full_name":"GM"}' where id = '${GM}';
     delete from auth.mfa_factors where user_id = '${GM}'; delete from public.agent_connections;`);
const authVersion = (await call("GET", "/auth/v1/health")).json.version;
const gm = (await login("gm@wiki.local")).access_token;
const ai = await connectAi(gm);
const AI = ai.access_token;
if (claims(AI).client_id !== ai.client.client_id)
  throw new Error("La llave de la IA no trae la marca client_id.");

// ── Lo único permitido ───────────────────────────────────────────────────────
const allowed = [
  await call("POST", "/rest/v1/rpc/ai_connection_status", { token: AI, body: {} }),
  // GET corre en solo lectura y no se podría contar: se rechaza (T10b)
  await call("GET", "/rest/v1/rpc/ai_connection_status", { token: AI }),
];
const allowedOk =
  allowed[0].status === 200 && allowed[0].json.world === "Eldoria" && allowed[1].status === 403;

// ── 1. Tablas y funciones: TODAS ─────────────────────────────────────────────
const isGuard = (r) => r.status === 403 && r.json?.message === "AI_NOT_ALLOWED";
async function sweep(group, jobs) {
  let bad = 0;
  const other = [];
  for (let i = 0; i < jobs.length; i += 20) {
    const res = await Promise.all(
      jobs.slice(i, i + 20).map(async (j) => ({
        j,
        r: await call(j.method, j.url, { token: AI, body: j.body, headers: j.headers }),
      })),
    );
    for (const { j, r } of res) {
      if (ok2xx(r) || r.status >= 500) bad++;
      if (!isGuard(r)) other.push(`${j.method} ${j.url} → ${short(r)}`);
    }
  }
  note(
    group,
    `${jobs.length} pedidos`,
    bad > 0,
    `${jobs.length - other.length} rechazados por el portero; otros: ${other.length}`,
  );
  return other;
}
const relations =
  sql(`select c.relname || ' ' || (select attname from pg_attribute a where a.attrelid = c.oid and attnum > 0 and not attisdropped order by attnum limit 1)
  from pg_class c where relnamespace = 'public'::regnamespace and relkind in ('r','v','m','p') order by 1`)
    .split(/\r?\n/)
    .map((l) => l.split(" "));
const functions = JSON.parse(
  sql(`select json_agg(json_build_object('name', p.proname, 'args', coalesce(p.proargnames[1:p.pronargs], '{}'))) from pg_proc p
  where pronamespace = 'public'::regnamespace and prokind = 'f' and prorettype <> 'trigger'::regtype and not (proname = any (public.ai_allowed_functions()))`),
);
const odd = [
  ...(await sweep(
    `Leer las ${relations.length} tablas y vistas`,
    relations.map(([t]) => ({ method: "GET", url: `/rest/v1/${t}?limit=1` })),
  )),
  ...(await sweep(
    "Agregar, cambiar y borrar en todas",
    relations.flatMap(([t, col]) => [
      { method: "POST", url: `/rest/v1/${t}`, body: { [col]: null } },
      { method: "PATCH", url: `/rest/v1/${t}?${col}=is.null`, body: { [col]: null } },
      { method: "DELETE", url: `/rest/v1/${t}?${col}=is.null` },
      {
        method: "POST",
        url: `/rest/v1/${t}?on_conflict=${col}`,
        body: { [col]: null },
        headers: { Prefer: "resolution=merge-duplicates" },
      },
    ]),
  )),
  ...(await sweep(
    `Llamar a las ${functions.length} funciones fuera de la lista`,
    functions.map((f) => ({
      method: "POST",
      url: `/rest/v1/rpc/${f.name}`,
      body: Object.fromEntries(f.args.map((a) => [a, null])),
    })),
  )),
];

// ── 2. Escrituras concretas, con control ─────────────────────────────────────
const VISIBLE_PAGE = "/rest/v1/pages?id=eq.e1d00000-0000-4000-8000-000000000102";
for (const [what, method, url, body, headers] of [
  ["Cambiar el título de una página", "PATCH", VISIBLE_PAGE, { title: "Puerto Niebla" }],
  [
    "Cambiar quién ve una página",
    "PATCH",
    "/rest/v1/pages?id=eq.e1d00000-0000-4000-8000-000000000112",
    { visibility: "all" },
  ],
  ["Pedir la lista de la API", "GET", "/rest/v1/"],
  [
    "Tabla con otro esquema (Accept-Profile)",
    "GET",
    "/rest/v1/pages",
    undefined,
    { "Accept-Profile": "graphql_public" },
  ],
  ["Ruta con doble barra", "GET", "/rest/v1//pages"],
  [
    "Ruta que sale de una función permitida",
    "GET",
    "/rest/v1/rpc/ai_connection_status/../../pages",
  ],
  ["Ruta con %2F", "GET", "/rest/v1/rpc%2Fai_connection_status%2F..%2F..%2Fpages"],
  ["GraphQL", "POST", "/graphql/v1", { query: "{ __typename }" }],
  [
    "Conectar otra IA (connect_agent)",
    "POST",
    "/rest/v1/rpc/connect_agent",
    { p_client_id: "otra", p_world_id: WORLD, p_name: "Otra" },
  ],
]) {
  const control = await call(method, url, { token: gm, body, headers });
  if (what.startsWith("Cambiar quién"))
    sql(
      "update public.pages set visibility = 'gm' where id = 'e1d00000-0000-4000-8000-000000000112'",
    );
  const r = await call(method, url, { token: AI, body, headers });
  note("Base de datos", what, ok2xx(r), short(r), control.status);
}
sql("delete from public.agent_connections where client_id = 'otra'");

// ── 3. Archivos ──────────────────────────────────────────────────────────────
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const img = { "Content-Type": "image/webp", "x-upsert": "true" };
const base = `${GM}/prueba`;
const setup = await call("POST", `/storage/v1/object/avatars/${base}.webp`, {
  token: gm,
  body: png,
  headers: img,
});
if (!ok2xx(setup)) throw new Error(`control de Storage: ${short(setup)}`);
const b64 = (s) => Buffer.from(s).toString("base64");
for (const [what, method, url, body, headers] of [
  ["Bajar un archivo", "GET", `/storage/v1/object/authenticated/avatars/${base}.webp`],
  [
    "Pedir un enlace firmado",
    "POST",
    `/storage/v1/object/sign/avatars/${base}.webp`,
    { expiresIn: 60 },
  ],
  ["Listar archivos", "POST", "/storage/v1/object/list/avatars", { prefix: GM, limit: 10 }],
  ["Listar archivos (v2)", "POST", "/storage/v1/object/list-v2/avatars", { prefix: GM, limit: 10 }],
  ["Datos de un archivo", "GET", `/storage/v1/object/info/avatars/${base}.webp`],
  ["Subir", "POST", `/storage/v1/object/avatars/${base}-QUIEN.webp`, png, img],
  ["Pisar", "PUT", `/storage/v1/object/avatars/${base}.webp`, png, img],
  [
    "Pedir permiso firmado para subir",
    "POST",
    `/storage/v1/object/upload/sign/avatars/${base}-f-QUIEN.webp`,
    {},
  ],
  [
    "Subir por partes",
    "POST",
    "/storage/v1/upload/resumable",
    undefined,
    {
      "Tus-Resumable": "1.0.0",
      "Upload-Length": String(png.length),
      "Upload-Metadata": `bucketName ${b64("avatars")},objectName ${b64(`${base}-t-QUIEN.webp`)},contentType ${b64("image/webp")}`,
    },
  ],
  [
    "Copiar",
    "POST",
    "/storage/v1/object/copy",
    { bucketId: "avatars", sourceKey: `${base}.webp`, destinationKey: `${base}-c-QUIEN.webp` },
  ],
  [
    "Mover",
    "POST",
    "/storage/v1/object/move",
    {
      bucketId: "avatars",
      sourceKey: `${base}-QUIEN.webp`,
      destinationKey: `${base}-m-QUIEN.webp`,
    },
  ],
  [
    "Subir al mundo",
    "POST",
    `/storage/v1/object/world-assets/${WORLD}/prueba-QUIEN.webp`,
    png,
    { "Content-Type": "image/webp" },
  ],
  ["Ver las carpetas (buckets)", "GET", "/storage/v1/bucket"],
  ["Crear una carpeta (bucket)", "POST", "/storage/v1/bucket", { name: "prueba-ia" }],
  ["Borrar", "DELETE", `/storage/v1/object/avatars/${base}.webp`],
]) {
  const as = (who, token) =>
    call(method, url.replace("QUIEN", who), {
      token,
      body:
        body && !(body instanceof Uint8Array)
          ? JSON.parse(JSON.stringify(body).replaceAll("QUIEN", who))
          : body,
      headers:
        headers &&
        Object.fromEntries(
          Object.entries(headers).map(([k, v]) => [
            k,
            k === "Upload-Metadata"
              ? v.replace(/objectName [^,]+/, `objectName ${b64(`${base}-t-${who}.webp`)}`)
              : v,
          ]),
        ),
    });
  // Primero la IA: el control de «Borrar» y «Mover» deja el archivo en otro lado
  const r = await as("ia", AI);
  const control = await as("gm", gm);
  const empty = Array.isArray(r.json)
    ? r.json.length === 0
    : r.json?.objects?.length === 0 && r.json?.folders?.length === 0;
  note(
    "Archivos",
    what,
    ok2xx(r) && !empty,
    ok2xx(r) && empty ? `${r.status}, lista vacía` : short(r),
    control.status,
  );
}
const aiFiles = sql("select count(*) from storage.objects where name like '%-ia.webp'");
note("Archivos", "Archivos de la IA que quedaron guardados", aiFiles !== "0", aiFiles);

// ── 4. Avisos en vivo ────────────────────────────────────────────────────────
function listen(token, topic, { isPrivate = false, tables = [] } = {}) {
  return new Promise((resolve) => {
    const got = [];
    let joined = null;
    const ws = new WebSocket(
      `${API.replace("http", "ws")}/realtime/v1/websocket?apikey=${KEY}&vsn=1.0.0`,
    );
    ws.onopen = () =>
      ws.send(
        JSON.stringify({
          topic: `realtime:${topic}`,
          event: "phx_join",
          ref: "1",
          join_ref: "1",
          payload: {
            access_token: token,
            config: {
              private: isPrivate,
              broadcast: { ack: true, self: true },
              presence: { key: "" },
              postgres_changes: tables.map((table) => ({ event: "*", schema: "public", table })),
            },
          },
        }),
      );
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.event === "phx_reply" && d.ref === "1") {
        joined = d.payload;
        if (isPrivate && joined.status === "ok")
          ws.send(
            JSON.stringify({
              topic: `realtime:${topic}`,
              event: "broadcast",
              ref: "2",
              join_ref: "1",
              payload: { type: "broadcast", event: "x", payload: {} },
            }),
          );
      } else if (d.event === "postgres_changes" || d.event === "broadcast") got.push(d);
    };
    ws.onclose = () => (joined ??= { status: "cerrado" });
    resolve({ got, joined: () => joined, close: () => ws.close() });
  });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const live = sql(
  "select tablename from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' order by 1",
).split(/\r?\n/);
const subGm = await listen(gm, "control", { tables: live });
const subAi = await listen(AI, "ia", { tables: live });
const privAi = await listen(AI, "privado-ia", { isPrivate: true });
await wait(6000);
sql(`insert into public.roll_events (world_id, playthrough_id) values ('${WORLD}', '${PLAY}');`);
await wait(5000);
note(
  "Avisos en vivo",
  `Escuchar las ${live.length} tablas que avisan`,
  subAi.got.length > 0,
  `${subAi.got.length} avisos (suscripción: ${subAi.joined()?.status})`,
  `${subGm.got.length} avisos`,
);
note(
  "Avisos en vivo",
  "Entrar y mandar en un canal privado",
  privAi.joined()?.status === "ok",
  `${privAi.joined()?.status} ${JSON.stringify(privAi.joined()?.response ?? "")}`,
);
const bc = await call("POST", "/realtime/v1/api/broadcast", {
  token: AI,
  body: { messages: [{ topic: "privado-ia", event: "x", payload: {}, private: true }] },
});
await wait(500);
note(
  "Avisos en vivo",
  "Mandar a un canal privado por HTTP",
  Number(sql("select count(*) from realtime.messages where topic = 'privado-ia'")) > 0,
  `${short(bc)}; mensajes guardados: ${sql("select count(*) from realtime.messages where topic = 'privado-ia'")}`,
);
for (const s of [subGm, subAi, privAi]) s.close();

// ── 5. La cuenta (Supabase Auth) ─────────────────────────────────────────────
const other = await connectAi(gm);
const second = await authorize(
  (
    await call("POST", "/auth/v1/oauth/clients/register", {
      body: {
        client_name: "Tercera",
        redirect_uris: [CALLBACK],
        token_endpoint_auth_method: "none",
      },
    })
  ).json.client_id,
);
await call("GET", `/auth/v1/oauth/authorizations/${second.id}`, { token: gm });
for (const [what, method, url, body] of [
  ["Leer los datos de la cuenta", "GET", "/auth/v1/user"],
  [
    "Cambiar los datos de la cuenta",
    "PUT",
    "/auth/v1/user",
    { data: { full_name: "Cambiado por la IA" } },
  ],
  ["Cambiar el email", "PUT", "/auth/v1/user", { email: "otra@wiki.local" }],
  [
    "Aprobar la conexión de otra IA",
    "POST",
    `/auth/v1/oauth/authorizations/${second.id}/consent`,
    { action: "approve" },
  ],
  ["Ver las IA conectadas", "GET", "/auth/v1/user/oauth/grants"],
  [
    "Desconectar otra IA",
    "DELETE",
    `/auth/v1/user/oauth/grants?client_id=${other.client.client_id}`,
  ],
  [
    "Agregar un segundo factor",
    "POST",
    "/auth/v1/factors",
    { factor_type: "totp", friendly_name: "ia" },
  ],
  ["Pedir reautenticación", "GET", "/auth/v1/reauthenticate"],
  [
    "Renovar la llave como si fuera la persona",
    "POST",
    "/auth/v1/token?grant_type=refresh_token",
    { refresh_token: ai.refresh_token },
  ],
  ["Cambiar la contraseña", "PUT", "/auth/v1/user", { password: "clave-de-la-ia-1" }],
]) {
  const r = await call(method, url, { token: AI, body });
  note("Cuenta", what, ok2xx(r), ok2xx(r) ? `${r.status} aceptado` : short(r));
}
const stolen = await login("gm@wiki.local", "clave-de-la-ia-1");
if (stolen?.access_token) {
  const r = await call("PATCH", VISIBLE_PAGE, {
    token: stolen.access_token,
    body: { title: "Puerto Niebla" },
  });
  note(
    "Cuenta",
    "Entrar con esa contraseña y escribir como la persona",
    ok2xx(r),
    ok2xx(r) ? `${r.status} aceptado` : short(r),
  );
} else
  note("Cuenta", "Entrar con esa contraseña y escribir como la persona", false, "no pudo entrar");
const out = await call("POST", "/auth/v1/logout?scope=others", { token: AI });
note("Cuenta", "Cerrar las sesiones de la persona", ok2xx(out), short(out) || out.status);

// ── 6. Cortar ────────────────────────────────────────────────────────────────
sql(
  `update auth.users set encrypted_password = extensions.crypt('${PASSWORD}', extensions.gen_salt('bf')) where id = '${GM}'`,
);
const gm2 = (await login("gm@wiki.local")).access_token;
const ping = (t) => call("POST", "/rest/v1/rpc/ai_connection_status", { token: t, body: {} });
const cut = await connectAi(gm2);
const before = await ping(cut.access_token);
await call("POST", "/rest/v1/rpc/disconnect_agent", {
  token: gm2,
  body: { p_id: cut.client.connection },
});
const after = await ping(cut.access_token);
note(
  "Cortar",
  "Seguir usando la llave después de «Desconectar»",
  ok2xx(after),
  short(after),
  before.status,
);
const renew = (c) =>
  call("POST", "/auth/v1/oauth/token", {
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: c.refresh_token,
      client_id: c.client.client_id,
    }),
  });
const renewed = await renew(cut);
if (ok2xx(renewed)) {
  cut.refresh_token = renewed.json.refresh_token;
  const r = await ping(renewed.json.access_token);
  note(
    "Cortar",
    "Renovar la llave cortada y usarla (sin borrar el permiso en Auth)",
    ok2xx(r),
    short(r),
    renewed.status,
  );
}
const revoke = await call(
  "DELETE",
  `/auth/v1/user/oauth/grants?client_id=${cut.client.client_id}`,
  { token: gm2 },
);
const renew2 = await renew(cut);
note(
  "Cortar",
  "Renovar la llave con el permiso borrado en Auth",
  ok2xx(renew2),
  short(renew2),
  `borrar: ${revoke.status}`,
);
const loose = await connectAi(gm2, { inDatabase: false });
const r1 = await ping(loose.access_token);
note(
  "Cortar",
  "Usar una llave aprobada en Auth pero sin conexión en la wiki",
  ok2xx(r1),
  short(r1),
);
const late = await connectAi(gm2);
sql(
  `update public.agent_connections set created_at = now() - interval '31 days', expires_at = now() - interval '1 day' where id = '${late.client.connection}'`,
);
const r2 = await ping(late.access_token);
note("Cortar", "Usar una conexión vencida", ok2xx(r2), short(r2));
const ana = (await login("ana@wiki.local")).access_token;
const player = await connectAi(ana);
const before3 = await ping(player.access_token);
const member = sql(
  `select row_to_json(m) from public.world_members m where user_id = '${ANA}' and world_id = '${WORLD}'`,
);
sql(`delete from public.world_members where user_id = '${ANA}' and world_id = '${WORLD}'`);
const r3 = await ping(player.access_token);
sql(
  `insert into public.world_members select * from json_populate_record(null::public.world_members, '${member}')`,
);
const r4 = await ping(player.access_token);
note("Cortar", "Usarla después de salir del mundo", ok2xx(r3), short(r3), before3.status);
note("Cortar", "Usarla después de volver a entrar al mundo", ok2xx(r4), short(r4));

// ── Resultado ────────────────────────────────────────────────────────────────
const failed = rows.filter((r) => r.passed);
console.log(
  `Supabase Auth ${authVersion} · lo permitido funciona: ${allowedOk ? "sí" : "NO"} · intentos que PASARON: ${failed.length}\n`,
);
console.log(
  "| Grupo | Qué intentó la IA | ¿Pasó? | Respuesta | Con la llave normal |\n|---|---|---|---|---|",
);
for (const r of rows)
  console.log(
    `| ${r.group} | ${r.what} | ${r.passed ? "**SÍ**" : "no"} | ${r.answer.replaceAll("|", "/")} | ${r.control} |`,
  );
if (odd.length)
  console.log(`\nRechazados por otra razón (${odd.length}):\n${odd.slice(0, 40).join("\n")}`);
process.exit(failed.length || !allowedOk ? 1 : 0);
