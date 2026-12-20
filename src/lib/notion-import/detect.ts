import { parseName } from "./names";
import type { Entry } from "./types";

// Reconocer qué se subió, sin que la persona tenga que decirlo.

/** Un .zip empieza con «PK» (0x50 0x4B). */
export function looksLikeZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

/** Un .zip por su nombre, su tipo o sus primeros bytes (Windows a veces lo llama «x-zip-compressed»). */
export function isZipFile(file: { name: string; type: string }, head: Uint8Array): boolean {
  return looksLikeZip(head) || /\.zip$/i.test(file.name) || /zip/i.test(file.type);
}

/** Texto que en realidad son bytes (un archivo comprimido leído como texto): nunca va al cuadro de pegar. */
export function looksBinary(text: string): boolean {
  return text.startsWith("PK") || text.includes("\u0000") || text.includes("\uFFFD");
}

/** ¿Es una exportación de Notion? Sus archivos llevan un código de 32 letras y números al final del nombre. */
export function isNotionExport(entries: Entry[]): boolean {
  const named = entries.filter((e) => {
    const name = parseName(e.path.slice(e.path.lastIndexOf("/") + 1));
    return (name.ext === "md" || name.ext === "csv") && name.id !== null;
  });
  return named.length >= 1;
}
