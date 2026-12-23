import { strToU8, zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import type { Backup } from "./read-backup";
import { nextBatch, type RestoreActions, RestoreFailed, runRestore } from "./run-restore";

const OLD = "e1d00000-0000-4000-8000-000000000001";
const NEW = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const WEBP = strToU8("RIFF\u0000\u0000\u0000\u0000WEBPVP8 ", true);
const REPORT = { removed: {}, emptied: {}, hidden: 0, missingFiles: 0 };

const backup = (rows: number, files: Backup["files"] = []): Backup => ({
  source: "h",
  worldId: OLD,
  name: "Eldoria",
  exportedAt: "",
  tables: [{ name: "blocks", rows: Array.from({ length: rows }, (_, n) => ({ n, w: OLD })) }],
  files,
  fileBytes: 0,
  missingFiles: 0,
  skipped: [],
  emptiedBlocks: 0,
  waiting: [],
});

/** Una base falsa: guarda las filas y sigue las reglas de `restore_world_rows`. */
function fakeBase(loadedBefore = 0) {
  const rows: { n: number; w: string }[] = Array.from({ length: loadedBefore }, (_, n) => ({
    n,
    w: NEW,
  }));
  let step = 0;
  const actions: RestoreActions = {
    rows: vi.fn<RestoreActions["rows"]>(async (_world, _table, offset, json) => {
      if (offset === rows.length) rows.push(...(JSON.parse(json) as typeof rows));
      return { ok: true, loaded: rows.length };
    }),
    uploadUrls: vi.fn<RestoreActions["uploadUrls"]>(async (_world, paths) => ({
      ok: true,
      urls: Object.fromEntries(paths.map((path) => [path, `u:${path}`])),
    })),
    advance: vi.fn<RestoreActions["advance"]>(async () => {
      step += 1;
      const done = step === 5 ? { slug: "eldoria-2", report: REPORT } : null;
      return { ok: true, step, steps: 5, done };
    }),
  };
  return { rows, actions };
}
const run = (
  data: Backup,
  actions: RestoreActions,
  extra: Partial<Parameters<typeof runRestore>[0]> = {},
) =>
  runRestore({
    backup: data,
    zip: zipSync({}),
    world: { worldId: NEW, loaded: {}, step: 0 },
    signal: new AbortController().signal,
    onProgress: () => {},
    actions,
    put: async () => {},
    thumb: async () => null,
    wait: async () => {},
    ...extra,
  });

describe("cargar un respaldo", () => {
  it("manda 2 500 filas en 3 tandas, con los identificadores nuevos", async () => {
    const { rows, actions } = fakeBase();
    const stages = new Set<string>();
    const onProgress = ({ stage }: { stage: string }) => stages.add(stage);
    expect(await run(backup(2500), actions, { onProgress })).toMatchObject({ slug: "eldoria-2" });
    expect(actions.rows).toHaveBeenCalledTimes(3);
    expect(rows.map(({ n }) => n)).toEqual(Array.from({ length: 2500 }, (_, n) => n));
    expect(new Set(rows.map(({ w }) => w))).toEqual(new Set([NEW]));
    expect([...stages]).toEqual(["rows", "files", "check"]);
  });

  it("parte una tanda ancha por su peso", () => {
    const wide = Array.from({ length: 5 }, () => ({ t: "ñ".repeat(700_000) }));
    expect(JSON.parse(nextBatch(wide, 0, OLD, NEW))).toHaveLength(2);
    expect(JSON.parse(nextBatch([{ t: "x".repeat(4_000_000) }], 0, OLD, NEW))).toHaveLength(1);
  });

  it("sigue donde quedó", async () => {
    const { rows, actions } = fakeBase(1200);
    await run(backup(2500), actions, {
      world: { worldId: NEW, loaded: { blocks: 1200 }, step: 0 },
    });
    expect(rows.map(({ n }) => n)).toEqual(Array.from({ length: 2500 }, (_, n) => n));
  });

  it("si se cortó en la comprobación final, no vuelve a cargar", async () => {
    const { actions } = fakeBase();
    await run(backup(10), actions, { world: { worldId: NEW, loaded: {}, step: 2 } });
    expect(actions.rows).not.toHaveBeenCalled();
  });

  it("una respuesta perdida no duplica filas", async () => {
    const { rows, actions } = fakeBase();
    const real = actions.rows;
    let lost = false;
    actions.rows = async (...args) => {
      const result = await real(...args);
      if (!lost) {
        lost = true;
        throw new TypeError("Failed to fetch");
      }
      return result;
    };
    await run(backup(1500), actions);
    expect(rows).toHaveLength(1500);
  });

  it("lo que la base rechaza no se reintenta", async () => {
    const { actions } = fakeBase();
    actions.rows = vi.fn(async () => ({ ok: false, error: "invalid" }) as const);
    const failed = run(backup(1), actions);
    await expect(failed).rejects.toBeInstanceOf(RestoreFailed);
    await expect(failed).rejects.toMatchObject({ reason: "invalid" });
    expect(actions.rows).toHaveBeenCalledTimes(1);
  });

  it("«Cancelar» corta sin terminar el mundo", async () => {
    const { actions } = fakeBase();
    const abort = new AbortController();
    const failed = run(backup(2500), actions, {
      signal: abort.signal,
      onProgress: ({ done }) => {
        if (done >= 1000) abort.abort();
      },
    });
    await expect(failed).rejects.toMatchObject({ name: "AbortError" });
    expect(actions.advance).not.toHaveBeenCalled();
  });

  it("sube cada archivo a la carpeta nueva, con su miniatura, y saltea el que ya estaba", async () => {
    const { actions } = fakeBase();
    const file = (name: string, thumb = false): Backup["files"][number] => ({
      entry: `archivos/${name}.webp`,
      path: `${OLD}/${name}.webp`,
      thumbPath: thumb ? `${OLD}/${name}_thumb.webp` : null,
      mime: "image/webp",
      size: WEBP.length,
    });
    const urls = actions.uploadUrls;
    actions.uploadUrls = async (world, paths) => {
      const result = await urls(world, paths);
      if (result.ok) result.urls[`${NEW}/ya.webp`] = null;
      return result;
    };
    const put = vi.fn(async () => {}).mockRejectedValueOnce(new TypeError("red"));
    await run(backup(1, [file("a", true), file("ya")]), actions, {
      zip: zipSync({ "archivos/a.webp": WEBP, "archivos/ya.webp": WEBP }),
      put,
      thumb: async (image) => image,
    });
    expect(put.mock.calls.map(([url]: unknown[]) => url)).toEqual([
      `u:${NEW}/a.webp`,
      `u:${NEW}/a.webp`,
      `u:${NEW}/a_thumb.webp`,
    ]);
  });
});
