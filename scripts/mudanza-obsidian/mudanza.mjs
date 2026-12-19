#!/usr/bin/env node
// Mudanza ÚNICA de una bóveda de Obsidian a la wiki (una partida, un personaje).
//
//   node scripts/mudanza-obsidian/mudanza.mjs --boveda <carpeta> --ensayo
//       Lee la bóveda y cuenta qué haría. No se conecta a ninguna base ni escribe nada.
//
//   node scripts/mudanza-obsidian/mudanza.mjs --boveda <carpeta> --mundo <slug> --campana <nombre> \
//        --partida <nombre> --personaje <nombre> [--url …]
//       Lo hace de verdad, con la sesión del GM (y, si se da, la de la dueña de la ficha).
//
//   node scripts/mudanza-obsidian/mudanza.mjs --deshacer <manifiesto.json>
//
// Variables de entorno (nunca van en la línea de comandos ni al repo):
//   WIKI_URL, WIKI_ANON_KEY, WIKI_GM_EMAIL, WIKI_GM_PASSWORD, y opcionales WIKI_OWNER_EMAIL, WIKI_OWNER_PASSWORD.
// Por defecto solo acepta la base de pruebas (127.0.0.1:56321); otra exige --permitir-destino.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { leerBoveda } from "./lib/leer.mjs";
import { deshacer, ejecutar } from "./lib/ejecutar.mjs";
import { planificar } from "../../src/lib/obsidian-import/plan.mjs";

const BOOLEANOS = new Set([
  "ensayo",
  "crear-estructura",
  "crear-ficha",
  "sin-jugador",
  "permitir-destino",
  "ayuda",
]);

export function leerArgumentos(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) throw new Error(`No entiendo «${a}».`);
    const k = a.slice(2);
    if (BOOLEANOS.has(k)) o[k] = true;
    else {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) throw new Error(`Falta el valor de --${k}.`);
      o[k] = v;
    }
  }
  return o;
}

const AYUDA = `Mudanza de una bóveda de Obsidian a la wiki.
  --boveda <carpeta>   la bóveda (obligatoria salvo con --deshacer)
  --ensayo             solo muestra lo que haría (no toca ninguna base)
  --mundo <slug> --campana <nombre> --partida <nombre> --personaje <nombre>
  --carpeta <título>   carpeta raíz de las páginas (por defecto: «Notas de <personaje>»)
  --visibilidad dueno|gm   quién ve lo importado (por defecto: la dueña y el GM)
  --salida <carpeta>   dónde se guardan el manifiesto y el archivo de ficha (fuera del repo)
  --deshacer <manifiesto.json>
  --sin-jugador   Si el personaje no existe, el GM lo crea SIN jugador en la partida y le importa la ficha
                  (no hace falta la sesión de la dueña; se asigna después desde la pantalla del GM).
  --crear-estructura --crear-ficha --jugador-id <uuid>   SOLO para pruebas
  --permitir-destino   acepta una base que no es la de pruebas`;

function imprimirResumen(plan, log) {
  const r = plan.resumen;
  log(
    `Páginas: ${r.paginas} (${r.carpetas} carpetas) · bloques: ${r.bloques} · objetos: ${r.objetos} · lienzos: ${r.lienzos}`,
  );
  const f = plan.ficha.resumen;
  log(
    `Ficha: ${f.valores} valores, ${f.nuevos} campos nuevos, ${f.notas} notas; sin lugar: ${f.sinLugar.length}`,
  );
  const porMotivo = {};
  for (const s of plan.sinLugar) porMotivo[s.motivo] = (porMotivo[s.motivo] ?? 0) + 1;
  for (const [k, n] of Object.entries(porMotivo)) log(`Sin lugar · ${k}: ${n}`);
  for (const [k, n] of Object.entries(plan.avisos.conteos)) log(`Aviso · ${k}: ${n}`);
  const porObj = {};
  for (const a of plan.avisosObjetos) porObj[a.tipo] = (porObj[a.tipo] ?? 0) + 1;
  for (const [k, n] of Object.entries(porObj)) log(`Objetos · ${k}: ${n}`);
  for (const l of plan.lienzos) {
    const por = {};
    for (const a of l.avisos) por[a.tipo] = (por[a.tipo] ?? 0) + 1;
    log(
      `Lienzo: ${l.nodos.length} tarjetas, ${l.conexiones.length} conexiones; ${Object.entries(por)
        .map(([k, n]) => `${k}=${n}`)
        .join(", ")}`,
    );
  }
}

export async function principal(argv, log = console.log) {
  const o = leerArgumentos(argv);
  if (o.ayuda) return log(AYUDA);
  const salida = o.salida ?? path.join(os.homedir(), ".wiki-rol-mudanza");
  const env = process.env;
  const cfg = {
    url: o.url ?? env.WIKI_URL ?? "http://127.0.0.1:56321",
    anonKey: env.WIKI_ANON_KEY,
    gm: { email: env.WIKI_GM_EMAIL, password: env.WIKI_GM_PASSWORD },
    owner: env.WIKI_OWNER_EMAIL
      ? { email: env.WIKI_OWNER_EMAIL, password: env.WIKI_OWNER_PASSWORD }
      : null,
    permitirDestino: Boolean(o["permitir-destino"]),
    salida,
  };
  const faltan = () => {
    const f = [];
    if (!cfg.anonKey) f.push("WIKI_ANON_KEY");
    if (!cfg.gm.email) f.push("WIKI_GM_EMAIL");
    if (!cfg.gm.password) f.push("WIKI_GM_PASSWORD");
    if (f.length > 0) throw new Error(`Faltan variables de entorno: ${f.join(", ")}.`);
  };

  if (o.deshacer) {
    faltan();
    const manifiesto = JSON.parse(fs.readFileSync(o.deshacer, "utf8"));
    return deshacer(manifiesto, cfg, log);
  }
  if (!o.boveda) throw new Error("Falta --boveda <carpeta>.");
  const boveda = leerBoveda(o.boveda);
  const plan = planificar(boveda, {
    personaje: o.personaje,
    carpetaRaiz: o.carpeta ?? `Notas de ${o.personaje ?? "la bóveda"}`,
  });
  imprimirResumen(plan, log);
  if (o.ensayo) {
    log("Ensayo: no se escribió nada.");
    return { plan };
  }
  for (const k of ["mundo", "campana", "partida", "personaje"]) {
    if (!o[k]) throw new Error(`Falta --${k}.`);
  }
  faltan();
  const resultado = await ejecutar(
    plan,
    {
      ...cfg,
      mundo: o.mundo,
      campana: o.campana,
      partida: o.partida,
      personaje: o.personaje,
      crearEstructura: Boolean(o["crear-estructura"]),
      crearFicha: Boolean(o["crear-ficha"]),
      sinJugador: Boolean(o["sin-jugador"]),
      jugadorId: o["jugador-id"],
      visibilidad: o.visibilidad ?? "dueno",
    },
    log,
  );
  log(`Manifiesto (para deshacer): ${resultado.archivoManifiesto}`);
  return resultado;
}

import { fileURLToPath } from "node:url";
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal(process.argv.slice(2)).catch((e) => {
    console.error(`✗ ${e.message}`);
    process.exit(1);
  });
}
