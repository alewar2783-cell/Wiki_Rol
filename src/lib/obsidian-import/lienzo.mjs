// Un lienzo de Obsidian (.canvas, JSON) → un tablero de la wiki. Lógica pura.
// Los tableros guardan tarjetas que REFERENCIAN páginas, notas sueltas (hasta 2000 letras) y conexiones.
// No tienen grupos, tamaños ni colores: el grupo pasa a ser una nota con su nombre, en su esquina.
import { esImagen } from "./markdown.mjs";

const TOPE_NOTA = 2000;
const TOPE_COORD = 100_000;
const limitar = (n) => Math.max(-TOPE_COORD, Math.min(TOPE_COORD, Math.round(Number(n) || 0)));

/**
 * `resolverArchivo(ruta)` → { pageId } si esa nota es una página de la wiki, o null.
 * Devuelve { nodos, conexiones, avisos }. Cada nodo: { id, pageId?, nota?, x, y, origen }.
 */
export function lienzoATablero(texto, resolverArchivo) {
  const avisos = [];
  let datos;
  try {
    datos = JSON.parse(texto);
  } catch {
    return { nodos: [], conexiones: [], avisos: [{ tipo: "lienzo_ilegible" }] };
  }
  const nodos = [];
  const ids = new Map(); // id del lienzo → id del nodo
  for (const n of datos.nodes ?? []) {
    const base = { x: limitar(n.x), y: limitar(n.y) };
    if (n.type === "file") {
      if (esImagen(n.file ?? "")) {
        avisos.push({ tipo: "imagen_sin_archivo", detalle: n.file });
        continue;
      }
      const r = resolverArchivo(n.file ?? "");
      if (!r?.pageId) {
        avisos.push({ tipo: "tarjeta_sin_pagina", detalle: n.file });
        continue;
      }
      if (n.subpath) avisos.push({ tipo: "subpath_perdido", detalle: `${n.file}${n.subpath}` });
      nodos.push({ id: n.id, pageId: r.pageId, ...base, origen: n.file });
    } else if (n.type === "text") {
      // Las notas del tablero son texto plano: se sacan las marcas de negrita y tachado
      let nota = String(n.text ?? "")
        .replace(/(\*\*|__|~~)/g, "")
        .trim();
      if (nota === "") continue;
      if (nota.length > TOPE_NOTA) {
        avisos.push({ tipo: "nota_recortada", detalle: String(nota.length) });
        nota = nota.slice(0, TOPE_NOTA);
      }
      nodos.push({ id: n.id, nota, ...base, origen: "texto" });
    } else if (n.type === "group") {
      const nota = String(n.label ?? "").trim();
      if (nota === "") continue;
      avisos.push({ tipo: "grupo_como_nota", detalle: nota });
      nodos.push({ id: n.id, nota: nota.slice(0, TOPE_NOTA), ...base, origen: "grupo" });
    } else if (n.type === "link") {
      avisos.push({ tipo: "enlace_web_perdido", detalle: n.url });
    }
  }
  for (const n of nodos) ids.set(n.id, n.id);
  const conexiones = [];
  for (const e of datos.edges ?? []) {
    if (!ids.has(e.fromNode) || !ids.has(e.toNode) || e.fromNode === e.toNode) {
      avisos.push({ tipo: "conexion_perdida" });
      continue;
    }
    conexiones.push({
      desde: e.fromNode,
      hacia: e.toNode,
      etiqueta: String(e.label ?? "").slice(0, 60),
      dirigida: (e.toEnd ?? "arrow") === "arrow",
    });
  }
  return { nodos, conexiones, avisos };
}
