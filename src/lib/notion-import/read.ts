import { unzipSync } from "fflate";
import { normalizePath } from "./names";
import type { Entry } from "./types";

// Lee el .zip de la exportación (en el navegador). Una carpeta se arma como lista de `Entry` desde la pantalla.

export const READ_LIMITS = {
  /** Peso máximo del .zip, en bytes. */
  zipBytes: 100 * 1024 * 1024,
  /** Archivos máximos dentro de la exportación. */
  files: 2000,
} as const;

export class ExportTooBigError extends Error {
  constructor(readonly reason: "zip" | "files") {
    super(`La exportación pasa el tope (${reason})`);
    this.name = "ExportTooBigError";
  }
}

const ignorable = (path: string) =>
  path
    .split("/")
    .some((part) => part === "__MACOSX" || part === ".DS_Store" || part.startsWith("._"));

/**
 * Descomprime la exportación. Notion a veces entrega un zip que contiene otro («…-Part-1.zip»): se abren
 * también, un nivel. Lanza `ExportTooBigError` antes de leer si el archivo o la cuenta pasan el tope.
 */
export function readZip(bytes: Uint8Array): Entry[] {
  if (bytes.byteLength > READ_LIMITS.zipBytes) throw new ExportTooBigError("zip");
  const out: Entry[] = [];
  const take = (files: Record<string, Uint8Array>, prefix: string, nested: boolean) => {
    for (const [name, data] of Object.entries(files)) {
      if (name.endsWith("/")) continue;
      const path = normalizePath(prefix + name);
      if (ignorable(path)) continue;
      if (nested && path.toLowerCase().endsWith(".zip")) {
        take(unzipSync(data), "", false);
        continue;
      }
      out.push({ path, data });
      if (out.length > READ_LIMITS.files) throw new ExportTooBigError("files");
    }
  };
  take(unzipSync(bytes), "", true);
  return out;
}
