import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildWorldZip } from "./build-zip";

type Row = Record<string, unknown>;
type Plan = NonNullable<Awaited<ReturnType<NonNullable<Opts["actions"]>["plan"]>>>;
type Opts = Parameters<typeof buildWorldZip>[0];

function fakeActions(data: {
  tables?: Record<string, Row[]>;
  files?: Plan["files"];
  /** ids que no devuelven URL firmada */
  noUrl?: string[];
}): NonNullable<Opts["actions"]> {
  const tables = data.tables ?? {};
  return {
    plan: async () => ({
      worldId: "w1",
      tables: Object.entries(tables).map(([name, rows]) => ({ name, count: rows.length })),
      files: data.files ?? [],
      totalFileBytes: 0,
      schemaVersion: "20270101000000",
    }),
    chunk: async (_slug, table, offset) => {
      const rows = tables[table] ?? [];
      const rest = rows.slice(offset, offset + 1000);
      return { rows: rest, next: offset + 1000 < rows.length ? offset + 1000 : null };
    },
    fileUrls: async (_slug, ids) =>
      Object.fromEntries(ids.filter((i) => !data.noUrl?.includes(i)).map((i) => [i, `u://${i}`])),
  };
}

const run = (actions: NonNullable<Opts["actions"]>, extra: Partial<Opts> = {}) =>
  buildWorldZip({
    worldSlug: "mi-mundo",
    signal: new AbortController().signal,
    onProgress: () => {},
    actions,
    fetchFile: async () => new Uint8Array([1, 2, 3]),
    ...extra,
  });

const open = async (blob: Blob) => unzipSync(new Uint8Array(await blob.arrayBuffer()));
const text = (z: Record<string, Uint8Array>, name: string) =>
  strFromU8(z[name] ?? new Uint8Array());
const json = (z: Record<string, Uint8Array>, name: string) => JSON.parse(text(z, name));

describe("buildWorldZip", () => {
  it("un mundo vacío trae manifest.json y LEEME.txt", async () => {
    const { blob, fileName, missing } = await run(fakeActions({}));
    const z = await open(blob);
    expect(Object.keys(z).sort()).toEqual(["LEEME.txt", "manifest.json"]);
    expect(missing).toEqual([]);
    expect(fileName).toMatch(/^mundo-mi-mundo-\d{4}-\d{2}-\d{2}\.zip$/);
    const m = json(z, "manifest.json");
    expect(m.formatVersion).toBe(1);
    expect(m.schemaVersion).toBe("20270101000000");
    expect(m.world).toEqual({ id: "w1", slug: "mi-mundo" });
    expect(m.files).toEqual({ count: 0, missing: [] });
    const readme = text(z, "LEEME.txt");
    expect(readme).toContain("secretos");
    expect(readme).toContain("relativ");
  });

  it("junta una tabla de 2 500 filas en 3 lotes sin perder ni duplicar", async () => {
    const rows = Array.from({ length: 2500 }, (_, i) => ({ id: `r${i}` }));
    let calls = 0;
    const actions = fakeActions({ tables: { roll_log: rows } });
    const inner = actions.chunk;
    actions.chunk = (...a) => (calls++, inner(...a));
    const z = await open((await run(actions)).blob);
    const got = json(z, "datos/roll_log.json") as Row[];
    expect(got).toHaveLength(2500);
    expect(new Set(got.map((r) => r.id)).size).toBe(2500);
    expect(calls).toBe(3);
    expect(json(z, "manifest.json").tables.roll_log).toBe(2500);
  });

  it("falla si un lote no avanza (next <= offset) en vez de ciclar", async () => {
    const actions = fakeActions({ tables: { roll_log: [{ id: "a" }] } });
    actions.chunk = async (_slug, _table, offset) => ({ rows: [{ id: "a" }], next: offset });
    await expect(run(actions)).rejects.toThrow(/no avanza/);
  });

  it("un archivo que falla dos veces queda en missing y en el manifest", async () => {
    const files = [
      { id: "a1", path: "w/x/a1.png", mime: "image/png", size: 3 },
      { id: "a2", path: "w/x/a2.mp3", mime: "audio/mpeg", size: 3 },
      { id: "a3", path: "w/x/a3.png", mime: "image/png", size: 3 },
    ];
    const attempts: Record<string, number> = {};
    const { blob, missing } = await run(fakeActions({ files, noUrl: ["a3"] }), {
      fetchFile: async (url) => {
        attempts[url] = (attempts[url] ?? 0) + 1;
        if (url === "u://a2") throw new Error("boom");
        return new Uint8Array([9]);
      },
    });
    expect(attempts["u://a2"]).toBe(2);
    expect(missing.map((m) => m.id).sort()).toEqual(["a2", "a3"]);
    const z = await open(blob);
    expect(Object.keys(z)).toContain("archivos/a1.png");
    expect(Object.keys(z)).not.toContain("archivos/a2.mp3");
    const m = json(z, "manifest.json");
    expect(m.files.count).toBe(1);
    expect(m.files.missing.map((x: { id: string }) => x.id).sort()).toEqual(["a2", "a3"]);
  });

  it("rechaza con AbortError si la señal ya estaba abortada", async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(run(fakeActions({}), { signal: ac.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rechaza con AbortError si se aborta a mitad de camino", async () => {
    const ac = new AbortController();
    const files = [{ id: "a1", path: "w/a1.png", mime: "image/png", size: 1 }];
    const p = run(fakeActions({ files }), {
      signal: ac.signal,
      fetchFile: async () => {
        ac.abort();
        return new Uint8Array([1]);
      },
    });
    await expect(p).rejects.toMatchObject({ name: "AbortError" });
  });

  it("arma las páginas según el árbol y no genera archivo para carpetas", async () => {
    const pages: Row[] = [
      {
        id: "f1",
        parent_id: null,
        kind: "folder",
        title: "Lugares",
        icon: null,
        visibility: "all",
      },
      {
        id: "p1",
        parent_id: "f1",
        kind: "page",
        title: "Taberna: el/Cuervo",
        icon: null,
        visibility: "all",
      },
      {
        id: "p2",
        parent_id: "f1",
        kind: "page",
        title: "Taberna: el/Cuervo",
        icon: null,
        visibility: "gm_only",
      },
      {
        id: "p3",
        parent_id: "ghost",
        kind: "page",
        title: "Huérfana",
        icon: null,
        visibility: "all",
      },
    ];
    const blocks: Row[] = [
      {
        id: "b1",
        page_id: "p1",
        parent_block_id: null,
        type: "image",
        content: { asset_id: "a1", caption: "Foto" },
        position: "a0",
      },
      {
        id: "b2",
        page_id: "p3",
        parent_block_id: null,
        type: "paragraph",
        content: {
          rich: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "mention", attrs: { page_id: "p1", title: "x" } }],
              },
            ],
          },
        },
        position: "a0",
      },
    ];
    const files = [{ id: "a1", path: "w/a1.webp", mime: "image/webp", size: 1 }];
    const z = await open((await run(fakeActions({ tables: { pages, blocks }, files }))).blob);
    const names = Object.keys(z).filter((n) => n.startsWith("paginas/"));
    expect(names.sort()).toEqual([
      "paginas/Huérfana.md",
      "paginas/Lugares/Taberna- el-Cuervo (p2).md",
      "paginas/Lugares/Taberna- el-Cuervo.md",
    ]);
    const md = text(z, "paginas/Lugares/Taberna- el-Cuervo.md");
    expect(md).toContain("![Foto](../../archivos/a1.webp)");
    expect(text(z, "paginas/Huérfana.md")).toContain("[[Taberna: el/Cuervo]]");
  });

  it("informa progreso por etapa", async () => {
    const stages = new Set<string>();
    await run(fakeActions({ tables: { pages: [] } }), {
      onProgress: (p) => stages.add(p.stage),
    });
    expect(stages.has("tables")).toBe(true);
    expect(stages.has("zip")).toBe(true);
  });
});
