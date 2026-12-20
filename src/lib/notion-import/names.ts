// Nombres de la exportación de Notion: «Título <id de 32 hex>.md». Lógica pura.

const ID_AT_END = /\s([0-9a-f]{32})$/i;

/** Normaliza una ruta: separadores «/», sin «./» inicial, acentos en NFC (un Mac los exporta separados). */
export function normalizePath(path: string): string {
  return path
    .replaceAll("\\", "/")
    .replace(/^\.?\/+/, "")
    .normalize("NFC");
}

/** Decodifica un enlace relativo («Mi%20p%C3%A1gina.md»); si está mal codificado lo deja como vino. */
export function decodeHref(href: string): string {
  try {
    return decodeURIComponent(href);
  } catch {
    return href;
  }
}

export type ParsedName = {
  /** El nombre sin extensión ni id: «Mi página». */
  title: string;
  /** El id de 32 hex en minúsculas, si el nombre lo trae. */
  id: string | null;
  /** La extensión en minúsculas, sin punto («md», «csv»); vacía si no tiene. */
  ext: string;
};

/** Separa título, id y extensión del último tramo de una ruta (o de una carpeta). */
export function parseName(segment: string): ParsedName {
  const dot = segment.lastIndexOf(".");
  // Un punto en medio de un título de carpeta («Cap. 1 <id>») no es una extensión
  const hasExt = dot > 0 && /^[A-Za-z0-9]{1,5}$/.test(segment.slice(dot + 1));
  const base = hasExt ? segment.slice(0, dot) : segment;
  const ext = hasExt ? segment.slice(dot + 1).toLowerCase() : "";
  const withoutAll = ext === "csv" ? base.replace(/_all$/, "") : base;
  const match = ID_AT_END.exec(withoutAll);
  return {
    title: (match ? withoutAll.slice(0, match.index) : withoutAll).trim(),
    id: match ? match[1]!.toLowerCase() : null,
    ext,
  };
}

export function dirname(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "" : path.slice(0, slash);
}

export function basename(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** Resuelve un enlace relativo («../Otra/a.md») desde la carpeta de la página que lo contiene. */
export function resolveRelative(fromDir: string, href: string): string {
  const parts = fromDir ? fromDir.split("/") : [];
  for (const piece of normalizePath(decodeHref(href)).split("/")) {
    if (piece === "..") parts.pop();
    else if (piece !== "." && piece !== "") parts.push(piece);
  }
  return parts.join("/");
}
