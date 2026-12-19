// Medidor de base de datos (F12e). Uso (desde la raíz, Git Bash):
//   node scripts/rendimiento/medir-db.mjs
// Lee perf.json de la carpeta temporal (PERF_DIR o la de por defecto), inicia sesión como
// jugador y como GM contra el stack APARTE (wiki-rol-perf), mide con 1 corrida de calentamiento
// descartada + 20 medidas (mediana y p95) y escribe resultados-db.json + tabla Markdown por stdout.
// Solo lectura: no inserta, actualiza ni borra nada.
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { assertDirEsAparte, assertEsEntornoAparte, PROJECT_ID_PERF } from "./seguridad.mjs";
import { resumir } from "./estadisticas.mjs";

const LIMITE_BUSQUEDA_MS = 300;
const CORRIDAS = 20;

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
if (crudo == null)
  throw new Error(`Falta ${join(dir, "perf.json")}: corré entorno.mjs up y seed primero.`);
const perf = JSON.parse(crudo);
if (!perf.worldId || !perf.bigPageId || !perf.password) {
  throw new Error("perf.json está incompleto (¿falta correr entorno.mjs seed?).");
}
assertEsEntornoAparte({ apiUrl: perf.apiUrl, projectId: PROJECT_ID_PERF });

async function clienteComo(email) {
  const c = createClient(perf.apiUrl, perf.anonKey, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: perf.password });
  if (error) throw new Error(`No pude iniciar sesión como ${email}: ${error.message}`);
  return c;
}

// Una consulta que falla (p. ej. statement timeout) NO aborta el medidor: se cuenta como error,
// se guarda su tiempo hasta el fallo y la fila queda marcada ✘.
let erroresActuales = [];
async function tiempo(fn) {
  const t0 = performance.now();
  const r = await fn();
  const ms = performance.now() - t0;
  if (r && r.error) erroresActuales.push(r.error.message);
  return ms;
}

async function medir(fn) {
  erroresActuales = [];
  await fn(); // calentamiento, se descarta
  erroresActuales = [];
  const ms = [];
  for (let i = 0; i < CORRIDAS; i++) ms.push(await fn());
  return {
    ...resumir(ms),
    errores: erroresActuales.length,
    primerError: erroresActuales[0] ?? null,
  };
}

// Réplica de las consultas reales de la pantalla de una página.
// ESPEJO DE: getWorldTree y getPageView (src/server/queries/pages.ts) y getPageBlocks
// (src/server/queries/blocks.ts). Si esas funciones cambian (RPC, tabla, columnas o filtros),
// hay que actualizar esto a mano. Devuelve el tiempo de cada paso de la secuencia.
async function abrirPagina(c) {
  const arbol = await tiempo(() =>
    Promise.all([
      c.rpc("get_world_tree", { p_world_id: perf.worldId }),
      c
        .from("pages")
        .select("id")
        .eq("world_id", perf.worldId)
        .eq("kind", "page")
        .not("journal_participation_id", "is", null),
    ]).then(([a, b]) => (a.error ? a : b.error ? b : a)),
  );
  const vista = await tiempo(() => c.rpc("get_page_view", { p_page_id: perf.bigPageId }));
  const bloques = await tiempo(() => c.rpc("get_page_blocks", { p_page_id: perf.bigPageId }));
  return { arbol, vista, bloques, total: arbol + vista + bloques };
}

const PALABRAS = "reino dragón traidor ceniza torre sombra rio antiguo piedra luna ".split(" ");
let q200 = "";
for (let i = 0; q200.length < 200; i++) q200 += PALABRAS[i % PALABRAS.length] + " ";
q200 = q200.slice(0, 200);

const BUSQUEDAS = [
  ["dragon", "dragon"],
  ["dragón", "dragón"],
  ["drag", "drag"],
  ["reino traidor", "reino traidor"],
  ["200 caracteres", q200],
  ["zzzzqq (sin resultados)", "zzzzqq"],
  ["a (una letra)", "a"],
  ["vacía", ""],
];

async function contarPaginas(c) {
  const { count, error } = await c
    .from("pages")
    .select("id", { count: "exact", head: true })
    .eq("world_id", perf.worldId);
  if (error) throw new Error(`No pude contar páginas: ${error.message}`);
  return count ?? 0;
}

async function medirRol(rol, email) {
  const c = await clienteComo(email);
  const visibles = await contarPaginas(c);
  const filas = [];
  for (const [nombre, q] of BUSQUEDAS) {
    const r = await medir(() =>
      tiempo(() => c.rpc("search_world", { p_world_id: perf.worldId, p_query: q, p_limit: 20 })),
    );
    const { data } = await c.rpc("search_world", {
      p_world_id: perf.worldId,
      p_query: q,
      p_limit: 20,
    });
    filas.push({
      operacion: `search_world «${nombre}»`,
      resultados: data?.length ?? 0,
      limite: LIMITE_BUSQUEDA_MS,
      ...r,
    });
  }
  // abrir página grande: se mide la secuencia entera; se reporta cada paso
  erroresActuales = [];
  await abrirPagina(c);
  erroresActuales = [];
  const pasos = { arbol: [], vista: [], bloques: [], total: [] };
  for (let i = 0; i < CORRIDAS; i++) {
    const r = await abrirPagina(c);
    for (const k of Object.keys(pasos)) pasos[k].push(r[k]);
  }
  const { data: bl } = await c.rpc("get_page_blocks", { p_page_id: perf.bigPageId });
  filas.push({
    operacion: `abrir página grande (${bl?.length ?? 0} bloques) — total`,
    limite: null,
    ...resumir(pasos.total),
    errores: erroresActuales.length,
    primerError: erroresActuales[0] ?? null,
  });
  filas.push({
    operacion: "  · get_world_tree + secciones",
    limite: null,
    ...resumir(pasos.arbol),
  });
  filas.push({ operacion: "  · get_page_view", limite: null, ...resumir(pasos.vista) });
  filas.push({ operacion: "  · get_page_blocks", limite: null, ...resumir(pasos.bloques) });
  for (const hops of [1, 2]) {
    const r = await medir(() =>
      tiempo(() => c.rpc("get_graph", { p_world_id: perf.worldId, p_hops: hops })),
    );
    filas.push({
      operacion: `get_graph del mundo entero (sin centro), p_hops=${hops}`,
      limite: null,
      ...r,
    });
  }
  // Con página central (lo que usa el grafo local) p_hops sí cuenta.
  for (const hops of [1, 2]) {
    const r = await medir(() =>
      tiempo(() =>
        c.rpc("get_graph", {
          p_world_id: perf.worldId,
          p_center_page_id: perf.bigPageId,
          p_hops: hops,
        }),
      ),
    );
    filas.push({
      operacion: `get_graph centrado en la página grande, p_hops=${hops}`,
      limite: null,
      ...r,
    });
  }
  return { rol, email, paginasVisibles: visibles, filas };
}

function tabla(resultados) {
  const f = (n) => n.toFixed(1);
  let md = "";
  for (const r of resultados) {
    md += `\n### ${r.rol} (${r.email}) — ve ${r.paginasVisibles} de ${r.paginasTotales} páginas\n\n`;
    md +=
      "| Operación | Resultados | p50 ms | p95 ms | máx ms | Límite | |\n|---|---|---|---|---|---|---|\n";
    for (const x of r.filas) {
      const marca =
        x.limite == null ? (x.errores ? "✘ error" : "") : x.errores || x.p95 > x.limite ? "✘" : "✔";
      const err = x.errores ? ` (${x.errores}/${CORRIDAS} con error: ${x.primerError})` : "";
      md += `| ${x.operacion}${err} | ${x.resultados ?? ""} | ${f(x.p50)} | ${f(x.p95)} | ${f(x.max)} | ${x.limite ?? "solo se reporta"} | ${marca} |\n`;
    }
  }
  return md;
}

const fallasDe = (resultados) =>
  resultados.flatMap((r) =>
    r.filas
      .filter((x) => x.limite != null && (x.errores || x.p95 > x.limite))
      .map((x) => `${r.rol}: ${x.operacion}`),
  );

if (process.argv.includes("--solo-tabla")) {
  // Vuelve a imprimir la tabla del último resultados-db.json sin medir de nuevo.
  const guardado = JSON.parse(readFileSync(join(dir, "resultados-db.json"), "utf8"));
  console.log(tabla(guardado.resultados));
  process.exit(0);
}
const gm = await clienteComo(perf.gmEmail);
const total = await contarPaginas(gm);
const resultados = [];
for (const [rol, email] of [
  ["jugador", perf.playerEmail],
  ["gm", perf.gmEmail],
]) {
  const r = await medirRol(rol, email);
  if (rol === "jugador" && r.paginasVisibles >= total) {
    throw new Error(
      `El jugador ve ${r.paginasVisibles} de ${total} páginas (100 %): el mundo falso no tiene páginas ocultas y la medición del jugador no vale. Revisá el seed.`,
    );
  }
  r.paginasTotales = total;
  resultados.push(r);
}

writeFileSync(
  join(dir, "resultados-db.json"),
  JSON.stringify({ fecha: new Date().toISOString(), corridas: CORRIDAS, resultados }, null, 2),
);

console.log(tabla(resultados));
console.log(
  `(n = ${CORRIDAS} por fila, tras 1 corrida de calentamiento descartada; el veredicto usa p95; un error cuenta como ✘.)`,
);
const fallas = fallasDe(resultados);
if (fallas.length) console.log(`\nSuperan el límite: ${fallas.join("; ")}`);
