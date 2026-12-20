// Utilidades de texto de la mudanza. Lógica pura, sin leer ni escribir nada.

/** Minúsculas, sin acentos ni signos: para comparar nombres de notas y títulos. */
export function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Clave de campo: minúsculas, números y guion bajo (como pide la ficha). */
export function claveCampo(texto) {
  return normalizar(texto).replace(/ /g, "_").slice(0, 40);
}

/** Cuando el texto es solo emoji y signos (sin letras ni números). */
export function esSoloEmoji(texto) {
  const t = String(texto ?? "").trim();
  return t.length > 0 && t.length <= 16 && !/[\p{L}\p{N}]/u.test(t);
}

/** El primer número de un texto («341/370 (x2)» → 341), o null. */
export function primerNumero(texto) {
  const m = /-?\d+(?:[.,]\d+)?/.exec(String(texto ?? ""));
  return m ? Number(m[0].replace(",", ".")) : null;
}

/** «65/65» → { current: 65, max: 65 }; sin barra, null. */
export function parRecurso(texto) {
  const m = /(-?\d+(?:[.,]\d+)?)\s*\/\s*(-?\d+(?:[.,]\d+)?)/.exec(String(texto ?? ""));
  if (!m) return null;
  return { current: Number(m[1].replace(",", ".")), max: Number(m[2].replace(",", ".")) };
}

/** Quita lo que Obsidian usa para resaltar: **, ==, `, _ y los dos puntos del final. */
export function limpiarEtiqueta(texto) {
  return String(texto ?? "")
    .replace(/[*=`_]+/g, "")
    .replace(/[:：]\s*$/, "")
    .trim();
}
