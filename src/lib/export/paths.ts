const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** Un nombre de archivo que sirve en cualquier sistema: sin / \ : * ? " < > |, sin control, sin puntos ni espacios al final, sin nombres reservados de Windows. */
export function safeName(title: string): string {
  const cut = (text: string) => Array.from(text).slice(0, 80).join("");
  const trimEnd = (text: string) => text.replace(/[. ]+$/, "");
  const clean = trimEnd(cut(title.replace(/[/\\:*?"<>|\u0000-\u001f\u007f]/g, "-").trim()));
  if (clean === "" || /^\.+$/.test(clean)) return "sin-titulo";
  return RESERVED.test(clean) ? `-${clean}` : clean;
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
