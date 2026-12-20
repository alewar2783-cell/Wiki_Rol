// Objetos del inventario de la bóveda (una nota por objeto, con sus datos en el frontmatter)
// → objetos de la ficha (sheet_items). Lógica pura.
import { normalizar } from "../../../src/lib/obsidian-import/texto.mjs";

/** Cómo se escribe la rareza en la ficha (el molde usa estas; lo demás se conserva tal cual). */
const RAREZAS = {
  epico: "Épico",
  comun: "Común",
  heroico: "Heroico",
  raro: "Raro",
  mitico: "Mítico",
};

const entero = (v, tope) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(Math.max(Math.trunc(n), 0), tope) : null;
};

/** ¿Es la nota de un objeto? Tiene los datos de objeto en el frontmatter. */
export function esObjeto(archivo) {
  const fm = archivo.fm ?? {};
  return "Cantidad" in fm || "Equipado" in fm;
}

/**
 * Un objeto de la ficha. `avisos` junta lo que no cupo (para el resumen).
 * El texto del cuerpo NO se toca acá: va a la página del objeto.
 */
export function objetoDe(archivo, avisos) {
  const fm = archivo.fm ?? {};
  const tipos = (Array.isArray(fm.Tipo) ? fm.Tipo : fm.Tipo ? [fm.Tipo] : [])
    .map((t) => String(t).trim())
    .filter(Boolean)
    .slice(0, 40);
  let descripcion = String(fm["Descripción"] ?? fm.Descripcion ?? "").trim();
  const extras = [];
  for (const [k, v] of Object.entries(fm)) {
    if (
      [
        "Base",
        "Equipado",
        "Cantidad",
        "Usos",
        "Tipo",
        "Rareza",
        "Descripción",
        "Descripcion",
        "banner",
        "Portada",
      ].includes(k)
    )
      continue;
    extras.push(`${k}: ${v}`);
  }
  if (extras.length > 0) {
    avisos.push({ objeto: archivo.nombre, tipo: "datos_extra", detalle: extras.join("; ") });
    descripcion = [descripcion, ...extras].filter(Boolean).join(" · ");
  }
  if (descripcion.length > 2000) {
    avisos.push({
      objeto: archivo.nombre,
      tipo: "descripcion_larga",
      detalle: String(descripcion.length),
    });
    descripcion = descripcion.slice(0, 2000);
  }
  let rareza = fm.Rareza === undefined || fm.Rareza === "" ? null : String(fm.Rareza).trim();
  if (rareza !== null) {
    const normal = RAREZAS[normalizar(rareza)];
    if (normal) rareza = normal;
    else avisos.push({ objeto: archivo.nombre, tipo: "rareza_fuera_del_molde", detalle: rareza });
  }
  return {
    nombre: archivo.nombre.slice(0, 120),
    equipado: fm.Equipado === true,
    cantidad: entero(fm.Cantidad ?? 1, 1_000_000) ?? 1,
    usos: fm.Usos === undefined || fm.Usos === "" ? null : entero(fm.Usos, 1_000_000),
    tipos,
    rareza: rareza && rareza.length <= 60 ? rareza : null,
    descripcion,
    origen: archivo.rel,
  };
}
