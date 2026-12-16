/** Un nombre de archivo que sirve en cualquier sistema: sin / \ : * ? " < > | ni caracteres de control. */
export function safeName(title: string): string {
  const clean = title.replace(/[/\\:*?"<>|\u0000-\u001f\u007f]/g, "-").slice(0, 80);
  return clean.trim() === "" ? "sin-titulo" : clean;
}

/**
 * Ruta `dir/name.ext` que no choca con las ya usadas (sin distinguir mayúsculas, como Windows).
 * Si choca agrega ` (<shortId>)`; registra el resultado en `used`.
 */
export function uniquePath(
  used: Set<string>,
  dir: string,
  name: string,
  ext: string,
  shortId: string,
): string {
  const prefix = dir === "" ? "" : `${dir}/`;
  const keys = new Set([...used].map((p) => p.toLowerCase()));
  let path = `${prefix}${name}.${ext}`;
  if (keys.has(path.toLowerCase())) path = `${prefix}${name} (${shortId}).${ext}`;
  used.add(path);
  return path;
}
