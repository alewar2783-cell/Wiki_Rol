#!/usr/bin/env node
// Lista (ENSAYO, solo lectura) lo que se borraría de los datos de prueba de la web antes de la mudanza.
//
// Lee la base real con `supabase db query --linked` (Management API, sin claves en el repo). Cada consulta
// pasa por un guardia que solo deja SELECT: este script NO puede escribir. Todavía NO existe el modo que
// borra de verdad: se agrega después de que el dueño apruebe el listado.
//
// Uso (--workdir apunta a la carpeta del repo que tiene supabase/.temp con el proyecto enlazado):
//   node scripts/mudanza-obsidian/borrar-prueba.mjs --ensayo --workdir D:/Ale/Wiki_Rol \
//        --mundo <slug> --conservar-gm <correo del GM> [--usuarios-de-prueba a@x.com,b@y.com]
//
// Qué cuenta como «de prueba»: todo lo que cuelga de las PARTIDAS del mundo (personajes, fichas, inventario,
// páginas de partida y diarios, sesiones, tiradas, estado de mazmorras y niebla de esas partidas, enlaces),
// más los usuarios que se nombren en --usuarios-de-prueba. Se CONSERVA siempre: el mundo, la cuenta del GM,
// las campañas, los moldes de ficha, los temas, los mapas y las mazmorras (como contenido del mundo).
// Imprime cantidades; los correos salen enmascarados. Nada de esto va al repo.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Solo deja pasar un único SELECT (o WITH ... SELECT) sin escrituras. Lanza si no. */
export function soloLectura(sql) {
  const limpio = sql
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .trim()
    .replace(/;\s*$/, "");
  if (!/^(select|with)\b/i.test(limpio)) throw new Error("Solo se permiten consultas de lectura.");
  // Se mira fuera de los textos entre comillas simples
  const sinTextos = limpio.replace(/'(?:[^']|'')*'/g, "''");
  if (sinTextos.includes(";")) throw new Error("Solo se permite una consulta por vez.");
  const prohibido =
    /\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|copy|call|do|execute|set|vacuum|lock|merge)\b/i;
  if (prohibido.test(sinTextos)) throw new Error("La consulta tiene una palabra de escritura.");
  return limpio;
}

export function enmascarar(correo) {
  const [u, d = ""] = String(correo).split("@");
  return `${u.slice(0, 2)}***@${d}`;
}

function comillas(s) {
  return `'${String(s).replace(/'/g, "''")}'`;
}

export function leerArgumentos(argv) {
  const o = { ensayo: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--ensayo") o.ensayo = true;
    else if (a === "--ejecutar") o.ejecutar = true;
    else if (a.startsWith("--")) {
      const v = argv[++i];
      if (v === undefined) throw new Error(`Falta el valor de ${a}.`);
      o[a.slice(2)] = v;
    } else throw new Error(`No entiendo «${a}».`);
  }
  return o;
}

/** Corre una consulta de lectura contra la base enlazada y devuelve las filas. */
function consultar(sql, workdir) {
  const texto = soloLectura(sql);
  const archivo = path.join(os.tmpdir(), `borrar-prueba-${process.pid}.sql`);
  fs.writeFileSync(archivo, texto);
  try {
    const r = spawnSync(
      "pnpm",
      [
        "exec",
        "supabase",
        "db",
        "query",
        "--linked",
        "--workdir",
        workdir,
        "-f",
        archivo,
        "--output",
        "json",
      ],
      { encoding: "utf8", shell: process.platform === "win32" },
    );
    if (r.status !== 0) throw new Error(`La consulta falló: ${(r.stderr || r.stdout).slice(-400)}`);
    const i = r.stdout.indexOf("{");
    return JSON.parse(r.stdout.slice(i)).rows ?? [];
  } finally {
    fs.rmSync(archivo, { force: true });
  }
}

/**
 * El SQL del borrado: UN solo bloque (una sola transacción: si algo no cuadra, no se borra nada).
 * Borra las partidas del mundo (en cascada: participaciones, fichas, inventario, páginas de partida y
 * diarios, sesiones, tiradas, estado de mazmorras, niebla, enlaces), los personajes del mundo y las
 * campañas vacías que se nombren; renombra la campaña que se pida. Conserva el mundo, las cuentas, los
 * mapas, las mazmorras, los moldes y las páginas del mundo.
 */
export function sqlBorrado({
  mundo,
  partidasEsperadas,
  personajesEsperados,
  campanaVacia,
  renombrar,
}) {
  const m = comillas(mundo);
  const renombre = renombrar
    ? `update public.campaigns set name = ${comillas(renombrar.a)}
        where world_id = v_world and deleted_at is null and name = ${comillas(renombrar.de)};
       get diagnostics v_n = row_count;
       if v_n <> 1 then raise exception 'No se pudo renombrar la campaña (%)', v_n; end if;`
    : "";
  const vacia = campanaVacia
    ? `select id into v_vacia from public.campaigns where world_id = v_world and deleted_at is null
         and name = ${comillas(campanaVacia)}; -- si ya está en la papelera, no se toca
       if v_vacia is not null then
         if exists (select 1 from public.playthroughs where campaign_id = v_vacia)
            or exists (select 1 from public.quests where campaign_id = v_vacia)
            or exists (select 1 from public.pages where campaign_id = v_vacia)
            or exists (select 1 from public.themes where campaign_id = v_vacia) then
           raise exception 'La campaña a borrar no está vacía';
         end if;
         delete from public.campaigns where id = v_vacia;
       end if;`
    : "";
  return `do $borrado$
declare
  v_world uuid;
  v_vacia uuid;
  v_n int;
begin
  select id into v_world from public.worlds where slug = ${m};
  if v_world is null then raise exception 'No existe el mundo'; end if;
  select count(*) into v_n from public.playthroughs where world_id = v_world;
  if v_n <> ${Number(partidasEsperadas)} then raise exception 'Esperaba ${Number(partidasEsperadas)} partidas y hay %', v_n; end if;
  select count(*) into v_n from public.characters where world_id = v_world;
  if v_n <> ${Number(personajesEsperados)} then raise exception 'Esperaba ${Number(personajesEsperados)} personajes y hay %', v_n; end if;

  delete from public.playthroughs where world_id = v_world;
  delete from public.characters where world_id = v_world;
  ${vacia}
  ${renombre}

  if exists (select 1 from public.participations where world_id = v_world)
     or exists (select 1 from public.character_sheets where world_id = v_world)
     or exists (select 1 from public.pages where world_id = v_world and playthrough_id is not null) then
    raise exception 'Quedaron restos: se deshace todo';
  end if;
end
$borrado$`;
}

/** Corre el borrado (única escritura de este script). Exige el respaldo y confirma antes con el ensayo. */
function borrar(sql, workdir) {
  const archivo = path.join(os.tmpdir(), `borrar-prueba-escritura-${process.pid}.sql`);
  fs.writeFileSync(archivo, sql);
  try {
    const r = spawnSync(
      "pnpm",
      [
        "exec",
        "supabase",
        "db",
        "query",
        "--linked",
        "--workdir",
        workdir,
        "-f",
        archivo,
        "--output",
        "json",
      ],
      { encoding: "utf8", shell: process.platform === "win32" },
    );
    if (r.status !== 0)
      throw new Error(`El borrado falló (no se borró nada): ${(r.stderr || r.stdout).slice(-500)}`);
  } finally {
    fs.rmSync(archivo, { force: true });
  }
}

/** Las consultas del ensayo (se exportan para probarlas sin tocar una base). */
export function consultasEnsayo({ mundo }) {
  const m = comillas(mundo);
  return {
    mundo: `select w.id::text id, w.slug, (select count(*) from public.campaigns c where c.world_id = w.id)::int campanas
            from public.worlds w where w.slug = ${m}`,
    partidas: `select t.name, t.id::text id,
                 (select count(*) from public.participations p where p.playthrough_id = t.id)::int participaciones
               from public.playthroughs t join public.worlds w on w.id = t.world_id
               where w.slug = ${m} order by t.name`,
    // Cada tabla que cuelga de una partida, contada por partida (sigue el esquema: si aparece una tabla nueva, sale sola)
    porPartida: `select t.name partida, c.table_name tabla,
                   (xpath('/row/c/text()', query_to_xml(
                     format('select count(*) c from public.%I where playthrough_id = %L', c.table_name, t.id),
                     false, true, '')))[1]::text::int n
                 from public.playthroughs t
                 join public.worlds w on w.id = t.world_id and w.slug = ${m}
                 cross join (select i.table_name from information_schema.columns i
                             join information_schema.tables x on x.table_schema = i.table_schema
                               and x.table_name = i.table_name and x.table_type = 'BASE TABLE'
                             where i.table_schema = 'public' and i.column_name = 'playthrough_id') c
                 order by 1, 2`,
    personajes: `select ch.name, (ch.player_user_id is not null) con_jugador
                 from public.characters ch join public.worlds w on w.id = ch.world_id and w.slug = ${m}
                 order by ch.name`,
    usuarios: `select u.email, u.created_at::date creado,
                 coalesce((select string_agg(wm.role::text, ',') from public.world_members wm where wm.user_id = u.id), '-') roles,
                 exists (select 1 from public.worlds w where w.owner_id = u.id) es_dueno_de_mundo
               from auth.users u order by u.created_at`,
    conservados: `select 'mapas' k, count(*)::int n from public.maps m join public.worlds w on w.id = m.world_id and w.slug = ${m}
                  union all select 'mazmorras', count(*)::int from public.dungeons d join public.worlds w on w.id = d.world_id and w.slug = ${m}
                  union all select 'moldes de ficha', count(*)::int from public.sheet_templates s join public.worlds w on w.id = s.world_id and w.slug = ${m}
                  union all select 'paginas de mundo (sin partida)', count(*)::int from public.pages p join public.worlds w on w.id = p.world_id and w.slug = ${m} where p.playthrough_id is null`,
  };
}

async function main() {
  const o = leerArgumentos(process.argv.slice(2));
  if (!o.ensayo && !o.ejecutar) {
    throw new Error("Usá --ensayo (solo lectura) o --ejecutar (borra de verdad, con --respaldo).");
  }
  if (!o.mundo || !o.workdir || !o["conservar-gm"]) {
    throw new Error("Faltan --mundo, --workdir y --conservar-gm.");
  }
  const q = consultasEnsayo({ mundo: o.mundo });
  const dePrueba = (o["usuarios-de-prueba"] ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const gm = o["conservar-gm"].toLowerCase();

  const mundo = consultar(q.mundo, o.workdir)[0];
  if (!mundo) throw new Error("No existe ese mundo: no hay nada que listar.");
  console.log(
    `ENSAYO (solo lectura). Mundo conservado: ${mundo.slug} (${mundo.campanas} campañas).`,
  );

  const partidas = consultar(q.partidas, o.workdir);
  console.log(`\nPartidas que se borrarían: ${partidas.length}`);
  for (const p of partidas) console.log(`  - ${p.name} (${p.participaciones} participaciones)`);

  const filas = consultar(q.porPartida, o.workdir).filter((f) => f.n > 0);
  const total = new Map();
  for (const f of filas) total.set(f.tabla, (total.get(f.tabla) ?? 0) + f.n);
  console.log("\nFilas que cuelgan de esas partidas (total por tabla):");
  for (const [t, n] of [...total].sort()) console.log(`  - ${t}: ${n}`);

  const personajes = consultar(q.personajes, o.workdir);
  console.log(
    `\nPersonajes: ${personajes.length} (${personajes.filter((p) => p.con_jugador).length} con jugador)`,
  );

  const usuarios = consultar(q.usuarios, o.workdir);
  console.log(`\nUsuarios (${usuarios.length}):`);
  let aBorrar = 0;
  for (const u of usuarios) {
    const correo = String(u.email).toLowerCase();
    let destino = "SIN DECIDIR (no está en --usuarios-de-prueba)";
    if (correo === gm || u.es_dueno_de_mundo) destino = "SE CONSERVA (GM / dueño del mundo)";
    else if (dePrueba.includes(correo)) {
      destino = "SE BORRARÍA (de prueba)";
      aBorrar++;
    }
    console.log(`  - ${enmascarar(u.email)} · creado ${u.creado} · rol ${u.roles} · ${destino}`);
  }

  console.log("\nSe conserva siempre (contenido del mundo):");
  for (const c of consultar(q.conservados, o.workdir)) console.log(`  - ${c.k}: ${c.n}`);
  console.log(
    `\nResumen: ${partidas.length} partidas, ${personajes.length} personajes, ${aBorrar} usuarios de prueba.`,
  );
  if (!o.ejecutar) return console.log("Nada se borró (ensayo).");

  // --- Borrado de verdad -----------------------------------------------------------------------------
  if (!o.respaldo) throw new Error("Falta --respaldo <archivo .sql de antes del borrado>.");
  if (!fs.existsSync(o.respaldo) || fs.statSync(o.respaldo).size < 100_000)
    throw new Error("El respaldo no existe o está vacío: no se borra nada.");
  borrar(
    sqlBorrado({
      mundo: o.mundo,
      partidasEsperadas: partidas.length,
      personajesEsperados: personajes.length,
      campanaVacia: o["campana-vacia"],
      renombrar: o["renombrar-de"] ? { de: o["renombrar-de"], a: o["renombrar-a"] } : null,
    }),
    o.workdir,
  );
  console.log("Borrado hecho en una sola transacción. Corré --ensayo otra vez para confirmar.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  });
}
