import { strFromU8, unzipSync } from "fflate";
import { z } from "zod";
import { EXPORT_TABLES, WORLD_ROW } from "@/lib/export/tables";
import { cleanRows, isRow, type Row } from "./clean";
import { FILE_PATH, MAX_FILE_BYTES, MAX_ROWS, MAX_ZIP_BYTES } from "./limits";

// Abre el ZIP de un respaldo (F12a) y lo revisa entero antes de crear nada (T9). Es un archivo que cualquiera pudo editar:
// no se confía en ningún número que diga. La base vuelve a revisar todo al cargarlo.

/** Tope de las tablas ya abiertas: un ZIP chico puede esconder un archivo gigante. */
const MAX_DATA_BYTES = 400 * 1024 ** 2;

const FORMAT_VERSION = 1;

const MIMES: Record<string, string> = {
  webp: "image/webp",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  wav: "audio/wav",
  m4a: "audio/mp4",
};

/** Las columnas que la base acepta de cada tabla (`restore_world_schema`). */
export type RestoreSchema = Record<string, string[]>;

export type BackupFile = {
  /** Nombre adentro del ZIP. */
  entry: string;
  /** Dónde estaba guardado, con los identificadores viejos. */
  path: string;
  /** Dónde estaba su miniatura: el ZIP no la trae y se vuelve a hacer. */
  thumbPath: string | null;
  mime: string;
  size: number;
};

export type Backup = {
  /** Huella del ZIP: para seguir una restauración hace falta el mismo. */
  source: string;
  worldId: string;
  name: string;
  exportedAt: string;
  /** Filas listas para cargar, con los identificadores viejos. */
  tables: { name: string; rows: Row[] }[];
  files: BackupFile[];
  fileBytes: number;
  /** Archivos que el mundo tenía y no se van a poder subir. */
  missingFiles: number;
  /** Tablas y columnas del ZIP que esta versión ya no tiene. */
  skipped: string[];
  /** Bloques con contenido no válido: quedan vacíos. */
  emptiedBlocks: number;
  /** Personajes que tenían jugador. */
  waiting: string[];
};

export type BackupProblem = "tooBig" | "notOurs" | "newer" | "damaged" | "tooManyRows";
export type ReadBackup = { ok: true; backup: Backup } | { ok: false; problem: BackupProblem };

const manifestSchema = z.object({
  formatVersion: z.number().int().min(1),
  // Los ZIP de antes de la T9 no la traen
  schemaVersion: z
    .string()
    .regex(/^\d{14}$/)
    .optional(),
  exportedAt: z.iso.datetime(),
  world: z.object({ id: z.uuid() }),
});

class Problem extends Error {
  constructor(readonly problem: BackupProblem) {
    super(problem);
  }
}

const text = (value: unknown) => (typeof value === "string" ? value : null);
const extensionOf = (path: string) => /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? "";

function parse(bytes: Uint8Array | undefined, problem: BackupProblem): unknown {
  if (!bytes) throw new Problem(problem);
  try {
    const source = strFromU8(bytes);
    // La base no guarda el carácter nulo
    if (!source.includes("\\u0000")) return JSON.parse(source);
    return JSON.parse(source, (_key, value: unknown) =>
      typeof value === "string" ? value.replaceAll("\u0000", "") : value,
    );
  } catch {
    throw new Problem(problem);
  }
}

/** Las filas de una tabla: todas de este mundo, con las mismas columnas y sin lo que estaba en la papelera. */
function readRows(raw: unknown, table: string, worldId: string): Row[] {
  if (!Array.isArray(raw) || !raw.every(isRow)) throw new Problem("damaged");
  const worldColumn = table === WORLD_ROW.name ? "id" : "world_id";
  const keys = Object.keys(raw[0] ?? {});
  for (const row of raw) {
    const same =
      Object.keys(row).length === keys.length && keys.every((key) => Object.hasOwn(row, key));
    if (!same || (worldColumn in row && row[worldColumn] !== worldId)) throw new Problem("damaged");
  }
  const kept = raw.filter((row) => row.deleted_at == null);
  // Los jugadores no vuelven: ni siquiera se mandan sus números
  return table === "world_members" ? kept.filter((row) => row.role === "gm").slice(0, 1) : kept;
}

async function fingerprint(bytes: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function readBackup(
  bytes: Uint8Array,
  schema: RestoreSchema,
  schemaVersion: string,
): Promise<ReadBackup> {
  try {
    return { ok: true, backup: await read(bytes, schema, schemaVersion) };
  } catch (error) {
    if (error instanceof Problem) return { ok: false, problem: error.problem };
    throw error;
  }
}

async function read(bytes: Uint8Array, schema: RestoreSchema, version: string): Promise<Backup> {
  if (bytes.length > MAX_ZIP_BYTES) throw new Problem("tooBig");

  const sizes = new Map<string, number>();
  let dataBytes = 0;
  let opened: Record<string, Uint8Array>;
  try {
    opened = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (name.startsWith("archivos/")) sizes.set(name, originalSize);
        if (name !== "manifest.json" && !/^datos\/\w+\.json$/.test(name)) return false;
        dataBytes += originalSize;
        if (dataBytes > MAX_DATA_BYTES) throw new Problem("tooBig");
        return true;
      },
    });
  } catch (error) {
    throw error instanceof Problem ? error : new Problem("notOurs");
  }

  const manifest = manifestSchema.safeParse(parse(opened["manifest.json"], "notOurs"));
  if (!manifest.success) throw new Problem("notOurs");
  const { formatVersion, schemaVersion, exportedAt, world } = manifest.data;
  if (formatVersion > FORMAT_VERSION || (schemaVersion ?? "") > version) throw new Problem("newer");

  const skipped: string[] = [];
  const found = new Map<string, Row[]>();
  let total = 0;
  for (const [entry, content] of Object.entries(opened)) {
    if (entry === "manifest.json") continue;
    const table = entry.slice("datos/".length, -".json".length);
    if (!Object.hasOwn(schema, table)) {
      skipped.push(table);
      continue;
    }
    const rows = readRows(parse(content, "damaged"), table, world.id);
    total += rows.length;
    if (total > MAX_ROWS) throw new Problem("tooManyRows");
    found.set(table, rows);
  }
  const worldRow = found.get(WORLD_ROW.name);
  if (worldRow?.length !== 1) throw new Problem("damaged");

  const waiting = (found.get("characters") ?? [])
    .filter((row) => row.player_user_id != null)
    .map((row) => text(row.name) ?? "")
    .sort((a, b) => a.localeCompare(b, "es"));

  // Los archivos, según las filas de `assets`: lo demás que haya en la carpeta no se toca
  const files: BackupFile[] = [];
  const assets = found.get("assets") ?? [];
  const ours = (path: string) => path.startsWith(`${world.id}/`) && FILE_PATH.test(path);
  for (const row of assets) {
    const path = text(row.storage_path) ?? "";
    const extension = extensionOf(path);
    const entry = `archivos/${text(row.id) ?? ""}.${extension}`;
    const size = sizes.get(entry);
    const mime = Object.hasOwn(MIMES, extension) ? MIMES[extension] : undefined;
    if (!mime || !size || size > MAX_FILE_BYTES || !ours(path)) continue;
    const thumb = text(row.thumb_path);
    const thumbPath = mime === "image/webp" && thumb && ours(thumb) ? thumb : null;
    files.push({ entry, path, thumbPath, mime, size });
  }

  let emptiedBlocks = 0;
  const tables: Backup["tables"] = [];
  // El orden de la lista de exportar: primero el mundo
  for (const { name } of [WORLD_ROW, ...EXPORT_TABLES]) {
    const rows = found.get(name);
    if (!rows || rows.length === 0) continue;
    const known = new Set(schema[name]);
    const columns = Object.keys(rows[0] ?? {});
    const gone = columns.filter((column) => !known.has(column));
    skipped.push(...gone.map((column) => `${name}.${column}`));
    const kept =
      gone.length === 0
        ? rows
        : rows.map((row) =>
            Object.fromEntries(Object.entries(row).filter(([key]) => known.has(key))),
          );
    const clean = cleanRows(name, kept);
    emptiedBlocks += clean.emptied;
    tables.push({ name, rows: clean.rows });
  }

  return {
    source: await fingerprint(bytes),
    worldId: world.id,
    name: text(worldRow[0]?.name) ?? "",
    exportedAt,
    tables,
    files,
    fileBytes: files.reduce((sum, file) => sum + file.size, 0),
    missingFiles: assets.length - files.length,
    skipped,
    emptiedBlocks,
    waiting,
  };
}

/** Saca del ZIP los archivos pedidos. Uno que no es lo que dice su extensión no sale. */
export function openFiles(bytes: Uint8Array, files: BackupFile[]): Map<string, Uint8Array> {
  const wanted = new Map(files.map((file) => [file.entry, file]));
  const opened = unzipSync(bytes, {
    filter: ({ name, originalSize }) => wanted.has(name) && originalSize <= MAX_FILE_BYTES,
  });
  return new Map(
    Object.entries(opened).filter(
      ([name, content]) => wanted.get(name)?.mime !== "image/webp" || isWebp(content),
    ),
  );
}

const isWebp = (bytes: Uint8Array) =>
  strFromU8(bytes.subarray(0, 4), true) === "RIFF" &&
  strFromU8(bytes.subarray(8, 12), true) === "WEBP";
