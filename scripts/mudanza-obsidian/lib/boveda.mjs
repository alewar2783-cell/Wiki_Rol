// Lee una bóveda de Obsidian en tiempo de ejecución. Solo lee: nunca escribe en la carpeta.
import fs from "node:fs";
import path from "node:path";
import { normalizar } from "../../../src/lib/obsidian-import/texto.mjs";

/** Separa el frontmatter (--- … ---) del cuerpo. Subconjunto de YAML: claves, listas y textos. */
export function separarFrontmatter(texto) {
  const limpio = texto.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(limpio);
  if (!m) return { fm: {}, cuerpo: limpio };
  return { fm: leerYaml(m[1]), cuerpo: limpio.slice(m[0].length) };
}

function valorYaml(crudo) {
  const t = crudo.trim();
  if (t === "") return "";
  if (/^".*"$/.test(t) || /^'.*'$/.test(t)) return t.slice(1, -1);
  if (t === "true") return true;
  if (t === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  return t;
}

export function leerYaml(texto) {
  const fm = {};
  let clave = null;
  for (const linea of texto.split("\n")) {
    const item = /^\s+-\s*(.*)$/.exec(linea);
    if (item && clave) {
      if (!Array.isArray(fm[clave])) fm[clave] = fm[clave] === "" ? [] : [fm[clave]];
      fm[clave].push(valorYaml(item[1]));
      continue;
    }
    const par = /^([^\s:#][^:]*):\s*(.*)$/.exec(linea);
    if (par) {
      clave = par[1].trim();
      fm[clave] = valorYaml(par[2]);
    }
  }
  return fm;
}

/** Todos los archivos de la carpeta, con su ruta relativa (con «/»). */
export function leerBoveda(raiz) {
  const base = path.resolve(raiz);
  if (!fs.existsSync(base) || !fs.statSync(base).isDirectory()) {
    throw new Error("La carpeta de la bóveda no existe.");
  }
  const archivos = [];
  const recorrer = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith(".")) continue; // .obsidian y similares
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) {
        recorrer(abs);
        continue;
      }
      const rel = path.relative(base, abs).split(path.sep).join("/");
      const ext = path.extname(e.name).slice(1).toLowerCase();
      const archivo = { rel, nombre: path.basename(e.name, path.extname(e.name)), ext };
      if (ext === "md") {
        const { fm, cuerpo } = separarFrontmatter(fs.readFileSync(abs, "utf8"));
        Object.assign(archivo, { fm, cuerpo });
      } else if (ext === "canvas" || ext === "base") {
        archivo.texto = fs.readFileSync(abs, "utf8");
      }
      archivos.push(archivo);
    }
  };
  recorrer(base);
  archivos.sort((a, b) => a.rel.localeCompare(b.rel, "es", { numeric: true }));
  return { raiz: base, nombre: path.basename(base), archivos };
}

/**
 * Para resolver [[enlaces]]: por ruta (se compara el final, porque Obsidian suele escribir la ruta
 * desde la raíz de TODA la bóveda y acá solo está una carpeta) y por nombre sin acentos ni mayúsculas.
 */
export function crearResolvedor(archivos) {
  const porNombre = new Map();
  for (const a of archivos) {
    const k = normalizar(a.nombre);
    if (!porNombre.has(k)) porNombre.set(k, []);
    porNombre.get(k).push(a);
  }
  return function resolver(destino) {
    const limpio = destino.trim().replace(/\.(md|canvas|base)$/i, "");
    if (limpio === "") return { archivo: null, motivo: "vacio" };
    const partes = limpio.split("/").map(normalizar);
    if (partes.length > 1) {
      for (const a of archivos) {
        const mios = a.rel
          .replace(/\.[^.]+$/, "")
          .split("/")
          .map(normalizar);
        if (
          mios.length >= partes.length &&
          partes.every((p, i) => p === mios[mios.length - partes.length + i])
        ) {
          return { archivo: a };
        }
      }
    }
    const nombre = partes[partes.length - 1];
    const candidatos = porNombre.get(nombre) ?? [];
    if (candidatos.length === 0) return { archivo: null, motivo: "no_existe" };
    // Si hay varios con el mismo nombre, gana una nota .md antes que una base o un lienzo
    const md = candidatos.filter((c) => c.ext === "md");
    return { archivo: (md.length > 0 ? md : candidatos)[0], ambiguo: candidatos.length > 1 };
  };
}
