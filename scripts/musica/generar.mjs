#!/usr/bin/env node
// Baja el catálogo de Incompetech (Kevin MacLeod, CC BY 4.0) y deja en public/musica/ solo lo que usa la pantalla de Música.
//   node scripts/musica/generar.mjs
//
// Va copiado porque el sitio no deja leer su catálogo desde otra página. Los audios NO se copian: suenan desde su sitio,
// que publica esas direcciones para usarlas (https://incompetech.com/llms.txt). La única condición es citar al autor.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FUENTE = "https://incompetech.com/music/royalty-free/pieces.json";
const DESTINO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../public/musica/incompetech.json",
);

const limpio = (texto) =>
  String(texto ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const segundos = (duracion) =>
  String(duracion)
    .split(":")
    .reduce((total, parte) => total * 60 + (Number(parte) || 0), 0);

const respuesta = await fetch(FUENTE);
if (!respuesta.ok) throw new Error(`${FUENTE}: ${respuesta.status}`);
const piezas = (await respuesta.json())
  .filter((una) => una.title && /^[^/\\]+\.mp3$/i.test(una.filename ?? ""))
  // [título, archivo, segundos, climas, descripción]
  .map((una) => [
    limpio(una.title),
    una.filename,
    segundos(una.length),
    limpio(una.feel) === "None" ? "" : limpio(una.feel),
    limpio(una.description).slice(0, 160),
  ]);
if (piezas.length < 1000) throw new Error(`Solo ${piezas.length} temas: el catálogo cambió`);
fs.mkdirSync(path.dirname(DESTINO), { recursive: true });
fs.writeFileSync(DESTINO, `[\n${piezas.map((una) => JSON.stringify(una)).join(",\n")}\n]\n`);
console.log(`${piezas.length} temas en ${path.relative(process.cwd(), DESTINO)}`);
