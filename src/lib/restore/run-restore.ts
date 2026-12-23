import type { Row } from "./clean";
import { remapText } from "./ids";
import { type Backup, type BackupFile, openFiles } from "./read-backup";
import type { AdvanceResult, RestoreError, RestoreReport, RestoreResult } from "./types";

// Carga un respaldo ya revisado en el mundo nuevo (T9): filas por tandas, archivos de a 4 y la comprobación final. Cada
// parte se puede repetir sin duplicar nada, así que seguir una restauración cortada es correr esto otra vez.

const BATCH_ROWS = 1000;
/** Una Server Action no puede recibir más de ~4,5 MB. */
const BATCH_BYTES = 3_000_000;
const FILE_BATCH = 20;
const PARALLEL = 4;
const TRIES = 3;

export type RestoreActions = {
  /** `rows` es el JSON de la tanda. Devuelve cuántas filas de la tabla hay cargadas en total. */
  rows: (
    worldId: string,
    table: string,
    offset: number,
    rows: string,
  ) => Promise<RestoreResult<{ loaded: number }>>;
  /** Una dirección para subir cada ruta; `null` si ese archivo ya está. */
  uploadUrls: (
    worldId: string,
    paths: string[],
  ) => Promise<RestoreResult<{ urls: Record<string, string | null> }>>;
  advance: (worldId: string) => Promise<AdvanceResult>;
};

export type RestoreProgress = { stage: "rows" | "files" | "check"; done: number; total: number };

export type RunRestoreOptions = {
  backup: Backup;
  zip: Uint8Array;
  world: { worldId: string; loaded: Record<string, number>; step: number };
  signal: AbortSignal;
  onProgress: (progress: RestoreProgress) => void;
  actions: RestoreActions;
  put: (url: string, content: Blob, signal: AbortSignal) => Promise<void>;
  /** La miniatura de una imagen, o `null` si no se pudo hacer. */
  thumb: (image: Blob) => Promise<Blob | null>;
  wait?: (ms: number) => Promise<void>;
};

export class RestoreFailed extends Error {
  constructor(readonly reason: RestoreError) {
    super(reason);
  }
}

const encoder = new TextEncoder();

/** El JSON de las filas que siguen, con los identificadores nuevos: hasta 1 000 o 3 MB, y siempre al menos una. */
export function nextBatch(rows: Row[], offset: number, oldWorld: string, newWorld: string): string {
  const batch: string[] = [];
  let bytes = 0;
  for (const row of rows.slice(offset, offset + BATCH_ROWS)) {
    const text = remapText(JSON.stringify(row), oldWorld, newWorld);
    bytes += encoder.encode(text).length + 1;
    if (batch.length > 0 && bytes > BATCH_BYTES) break;
    batch.push(text);
  }
  return `[${batch.join(",")}]`;
}

/** Cuántas filas se van a cargar de cada tabla: la base no deja terminar si falta alguna. */
export const expectedRows = (backup: Backup): Record<string, number> =>
  Object.fromEntries(backup.tables.map(({ name, rows }) => [name, rows.length]));

export async function runRestore(
  options: RunRestoreOptions,
): Promise<{ slug: string; report: RestoreReport }> {
  const { backup, world, signal, onProgress, actions } = options;
  const { worldId } = world;
  const wait = options.wait ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));

  /** Reintenta lo que falló por la red. Una respuesta de la base que dice que no, no se reintenta. */
  async function attempt<T>(run: () => Promise<T>): Promise<T> {
    for (let turn = 1; ; turn += 1) {
      signal.throwIfAborted();
      try {
        return await run();
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof RestoreFailed || turn >= TRIES) throw error;
        await wait(turn * 1000);
      }
    }
  }
  const ok = <T extends object>(result: RestoreResult<T>): { ok: true } & T => {
    if (!result.ok) throw new RestoreFailed(result.error);
    return result;
  };

  if (world.step === 0) {
    await sendRows();
    await sendFiles();
  }
  for (;;) {
    const { step, steps, done } = await attempt(async () => ok(await actions.advance(worldId)));
    onProgress({ stage: "check", done: step, total: steps });
    if (done) return done;
  }

  async function sendRows() {
    const total = backup.tables.reduce((sum, table) => sum + table.rows.length, 0);
    let finished = 0;
    for (const { name, rows } of backup.tables) {
      let loaded = world.loaded[name] ?? 0;
      onProgress({ stage: "rows", done: finished + loaded, total });
      while (loaded < rows.length) {
        const offset = loaded;
        const batch = nextBatch(rows, offset, backup.worldId, worldId);
        const result = await attempt(async () =>
          ok(await actions.rows(worldId, name, offset, batch)),
        );
        // La base dice por dónde va: si una respuesta se perdió, no se repite la tanda
        if (result.loaded <= offset) throw new RestoreFailed("generic");
        loaded = result.loaded;
        onProgress({ stage: "rows", done: finished + loaded, total });
      }
      finished += rows.length;
    }
  }

  async function sendFiles() {
    const total = backup.files.length;
    let finished = 0;
    onProgress({ stage: "files", done: 0, total });
    for (let i = 0; i < total; i += FILE_BATCH) {
      signal.throwIfAborted();
      const batch = backup.files.slice(i, i + FILE_BATCH);
      const moved = (path: string) => remapText(path, backup.worldId, worldId);
      const paths = batch.flatMap(({ path, thumbPath }) =>
        thumbPath ? [moved(path), moved(thumbPath)] : [moved(path)],
      );
      const { urls } = await attempt(async () => ok(await actions.uploadUrls(worldId, paths)));
      const contents = openFiles(options.zip, batch);
      const queue = [...batch];
      const worker = async () => {
        for (let file = queue.shift(); file; file = queue.shift()) {
          const content = contents.get(file.entry);
          if (content) await sendFile(file, content, urls, moved);
          finished += 1;
          onProgress({ stage: "files", done: finished, total });
        }
      };
      await Promise.all(Array.from({ length: Math.min(PARALLEL, batch.length) }, worker));
    }
  }

  async function sendFile(
    { path, thumbPath, mime }: BackupFile,
    content: Uint8Array,
    urls: Record<string, string | null>,
    moved: (path: string) => string,
  ) {
    const blob = new Blob([content as BlobPart], { type: mime });
    const url = urls[moved(path)];
    if (url) await attempt(() => options.put(url, blob, signal));
    const thumbUrl = thumbPath ? urls[moved(thumbPath)] : null;
    if (!thumbUrl) return;
    const thumb = await options.thumb(blob).catch(() => null);
    if (thumb) await attempt(() => options.put(thumbUrl, thumb, signal));
  }
}
