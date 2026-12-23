// Frontmatter y resolución de [[enlaces]] de una bóveda de Obsidian. Lógica pura: sirve en la web y en el script.
import { normalizar } from "./texto.mjs";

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
  const lineas = texto.split("\n");
  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i];
    const item = /^\s+-\s*(.*)$/.exec(linea);
    if (item && clave) {
      if (!Array.isArray(fm[clave])) fm[clave] = fm[clave] === "" ? [] : [fm[clave]];
      fm[clave].push(valorYaml(item[1]));
      continue;
    }
    const par = /^([^\s:#][^:]*):\s*(.*)$/.exec(linea);
    if (!par) continue;
    clave = par[1].trim();
    // «Descripción: |-»: el texto son los renglones con sangría que siguen («>» los junta en uno)
    const bloque = /^([|>])[+-]?\s*$/.exec(par[2]);
    if (!bloque) {
      fm[clave] = valorYaml(par[2]);
      continue;
    }
    const renglones = [];
    while (i + 1 < lineas.length && /^(\s|$)/.test(lineas[i + 1]))
      renglones.push(lineas[++i].trim());
    fm[clave] = renglones.join(bloque[1] === "|" ? "\n" : " ").trim();
    clave = null;
  }
  return fm;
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
  // [[Alias]]: el `aliases:` de la cabecera de una nota también vale como nombre (solo si no hay una nota con ese nombre)
  const porAlias = new Map();
  for (const a of archivos) {
    const al = a.fm?.aliases;
    for (const x of Array.isArray(al) ? al : al ? [al] : []) {
      const k = normalizar(String(x));
      if (k !== "" && !porAlias.has(k)) porAlias.set(k, a);
    }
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
    if (candidatos.length === 0) {
      const porApodo = porAlias.get(nombre);
      return porApodo ? { archivo: porApodo } : { archivo: null, motivo: "no_existe" };
    }
    // Si hay varios con el mismo nombre, gana una nota .md antes que una base o un lienzo
    const md = candidatos.filter((c) => c.ext === "md");
    // («Kira.jpg», la foto de «Kira.md», no hace dudar: solo dos notas iguales)
    const posibles = md.length > 0 ? md : candidatos;
    return { archivo: posibles[0], ambiguo: posibles.length > 1 };
  };
}
