// Lee una bóveda de Obsidian desde una carpeta del disco. Solo lee: nunca escribe en la carpeta.
// El resto de la lectura (frontmatter, enlaces) es la misma que usa la web: src/lib/obsidian-import.
import fs from "node:fs";
import path from "node:path";
import { separarFrontmatter } from "../../../src/lib/obsidian-import/boveda.mjs";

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
