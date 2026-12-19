import { parseName } from "./names";
import type { Entry } from "./types";

// Reconocer qué se subió, sin que la persona tenga que decirlo.

/** Un .zip empieza con «PK» (0x50 0x4B). */
export function looksLikeZip(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

/** ¿Es una exportación de Notion? Sus archivos llevan un código de 32 letras y números al final del nombre. */
export function isNotionExport(entries: Entry[]): boolean {
  const named = entries.filter((e) => {
    const name = parseName(e.path.slice(e.path.lastIndexOf("/") + 1));
    return (name.ext === "md" || name.ext === "csv") && name.id !== null;
  });
  return named.length >= 1;
}
