import { beforeEach, describe, expect, test, vi } from "vitest";
import { DEFAULT_FILTERS } from "@/lib/image-edit/schema";
import { loadImageEditor } from "./image-edit";

const mocks = vi.hoisted(() => ({
  /** Resultado de las consultas que terminan en `.maybeSingle()`, por tabla. */
  single: {} as Record<string, unknown>,
  calls: [] as string[][],
  world: null as { id: string; myRole: "gm" | "player" } | null,
  blocks: [] as unknown[],
  urls: {} as Record<string, unknown>,
}));

// Un cliente de mentira: cualquier cadena de filtros termina en el resultado configurado para esa tabla
function chain(table: string) {
  const proxy: Record<string, unknown> = {};
  const handler =
    (name: string) =>
    (...args: unknown[]) => {
      mocks.calls.push([table, name, ...args.map(String)]);
      return proxy;
    };
  for (const name of ["select", "eq", "is"]) proxy[name] = handler(name);
  proxy.maybeSingle = () => Promise.resolve({ data: mocks.single[table] ?? null });
  return proxy;
}

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ from: chain }),
}));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: async () => mocks.world }));
vi.mock("@/server/queries/blocks", () => ({
  getPageBlocks: async () => mocks.blocks,
  flattenBlocks: (nodes: { children: unknown[] }[]): unknown[] =>
    nodes.flatMap((node) => [node, ...(node.children as typeof nodes)]),
}));
vi.mock("@/server/queries/assets", () => ({ getImageUrls: async () => mocks.urls }));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WORLD = ID(1);
const PAGE = ID(2);
const BLOCK = ID(3);
const MAP = ID(4);
const LAYER = ID(5);
const ASSET = ID(10);
const SOURCE = ID(11);

const bloque = { kind: "bloque", id: BLOCK, pageId: PAGE } as const;

const info = (width: number, height: number) => ({
  url: "https://x/original.webp",
  thumbUrl: "https://x/thumb.webp",
  width,
  height,
});

beforeEach(() => {
  mocks.calls = [];
  mocks.world = { id: WORLD, myRole: "gm" };
  mocks.blocks = [
    { id: BLOCK, type: "image", content: { asset_id: ASSET, caption: "Pie" }, children: [] },
  ];
  mocks.single = {
    assets: { id: ASSET, kind: "image", width: 1200, height: 800 },
    pages: { id: PAGE },
  };
  mocks.urls = { [ASSET]: info(1200, 800), [SOURCE]: info(1200, 800) };
});

describe("loadImageEditor", () => {
  test("quien no es GM del mundo recibe not_found (y no se lee nada más)", async () => {
    mocks.world = { id: WORLD, myRole: "player" };
    expect(await loadImageEditor("mundo", ASSET, bloque)).toEqual({ status: "not_found" });
    expect(mocks.calls).toEqual([]);
  });

  test("un mundo que no se ve (null) es not_found", async () => {
    mocks.world = null;
    expect(await loadImageEditor("mundo", ASSET, bloque)).toEqual({ status: "not_found" });
  });

  test("un bloque que apunta a otra imagen es not_found", async () => {
    mocks.blocks = [{ id: BLOCK, type: "image", content: { asset_id: ID(99) }, children: [] }];
    expect(await loadImageEditor("mundo", ASSET, bloque)).toEqual({ status: "not_found" });
  });

  test("un bloque que no existe (o no es de imagen) es not_found", async () => {
    mocks.blocks = [{ id: BLOCK, type: "text", content: { asset_id: ASSET }, children: [] }];
    expect(await loadImageEditor("mundo", ASSET, bloque)).toEqual({ status: "not_found" });
    mocks.blocks = [];
    expect(await loadImageEditor("mundo", ASSET, bloque)).toEqual({ status: "not_found" });
  });

  test("un bloque de una página de otro mundo (o borrada) es not_found", async () => {
    mocks.single.pages = null;
    expect(await loadImageEditor("mundo", ASSET, bloque)).toEqual({ status: "not_found" });
  });

  test("encuentra el bloque aunque esté dentro de otro", async () => {
    mocks.blocks = [
      {
        id: ID(50),
        type: "column",
        content: {},
        children: [{ id: BLOCK, type: "image", content: { asset_id: ASSET }, children: [] }],
      },
    ];
    expect((await loadImageEditor("mundo", ASSET, bloque)).status).toBe("ok");
  });

  test("un mapa cuya base es otra imagen es not_found; si coincide, abre", async () => {
    mocks.single.maps = { base_asset_id: ID(99) };
    expect(await loadImageEditor("mundo", ASSET, { kind: "mapa", id: MAP })).toEqual({
      status: "not_found",
    });
    mocks.single.maps = { base_asset_id: ASSET };
    expect((await loadImageEditor("mundo", ASSET, { kind: "mapa", id: MAP })).status).toBe("ok");
    // El mapa se busca en ESTE mundo
    expect(mocks.calls).toContainEqual(["maps", "eq", "world_id", WORLD]);
  });

  test("una capa que apunta a otra imagen es not_found; si coincide, abre", async () => {
    mocks.single.map_layers = { asset_id: ID(99) };
    expect(await loadImageEditor("mundo", ASSET, { kind: "capa", id: LAYER })).toEqual({
      status: "not_found",
    });
    mocks.single.map_layers = { asset_id: ASSET };
    expect((await loadImageEditor("mundo", ASSET, { kind: "capa", id: LAYER })).status).toBe("ok");
  });

  test("un mapa o una capa que no existen son not_found", async () => {
    expect(await loadImageEditor("mundo", ASSET, { kind: "mapa", id: MAP })).toEqual({
      status: "not_found",
    });
    expect(await loadImageEditor("mundo", ASSET, { kind: "capa", id: LAYER })).toEqual({
      status: "not_found",
    });
  });

  test("un archivo que no es del mundo o está en la papelera (sin fila) es not_found", async () => {
    mocks.single.assets = null;
    expect(await loadImageEditor("mundo", ASSET, bloque)).toEqual({ status: "not_found" });
    expect(mocks.calls).toContainEqual(["assets", "eq", "world_id", WORLD]);
    expect(mocks.calls).toContainEqual(["assets", "is", "deleted_at", "null"]);
  });

  test("5000×3000 es too_big", async () => {
    mocks.single.assets = { id: ASSET, kind: "image", width: 5000, height: 3000 };
    expect(await loadImageEditor("mundo", ASSET, bloque)).toEqual({ status: "too_big" });
  });

  test("un archivo sin medidas conocidas es too_big", async () => {
    mocks.single.assets = { id: ASSET, kind: "image", width: null, height: null };
    expect(await loadImageEditor("mundo", ASSET, bloque)).toEqual({ status: "too_big" });
  });

  test("si no se puede firmar la URL del archivo, not_found", async () => {
    mocks.urls = {};
    expect(await loadImageEditor("mundo", ASSET, bloque)).toEqual({ status: "not_found" });
  });

  test("una imagen sin fila de edición abre con el documento vacío y edited:false", async () => {
    expect(await loadImageEditor("mundo", ASSET, bloque)).toEqual({
      status: "ok",
      data: {
        worldId: WORLD,
        currentAssetId: ASSET,
        sourceAssetId: ASSET,
        sourceUrl: "https://x/original.webp",
        width: 1200,
        height: 800,
        doc: { annotations: [], filters: DEFAULT_FILTERS },
        edited: false,
        kind: "image",
      },
    });
  });

  test("una imagen con fila de edición abre con la original y el documento de la fila", async () => {
    const rect = {
      id: ID(60),
      type: "rect",
      color: "#ff0000",
      strokeWidth: 4,
      x: 10,
      y: 20,
      width: 100,
      height: 50,
    };
    const filters = { ...DEFAULT_FILTERS, sepia: true };
    mocks.single.image_edits = {
      source_asset_id: SOURCE,
      annotations: [rect],
      filters,
    };
    const result = await loadImageEditor("mundo", ASSET, bloque);
    expect(result).toMatchObject({
      status: "ok",
      data: {
        currentAssetId: ASSET,
        sourceAssetId: SOURCE,
        doc: { annotations: [rect], filters },
        edited: true,
        kind: "image",
      },
    });
    // La fila se busca por el archivo actual
    expect(mocks.calls).toContainEqual(["image_edits", "eq", "asset_id", ASSET]);
  });

  test("el tipo del archivo de un mapa es «map»", async () => {
    mocks.single.maps = { base_asset_id: ASSET };
    mocks.single.assets = { id: ASSET, kind: "map", width: 1200, height: 800 };
    const result = await loadImageEditor("mundo", ASSET, { kind: "mapa", id: MAP });
    expect(result).toMatchObject({ status: "ok", data: { kind: "map" } });
  });

  test("las formas guardadas se recortan a la imagen, y un documento corrupto vuelve vacío", async () => {
    mocks.single.image_edits = {
      source_asset_id: SOURCE,
      annotations: [
        { id: ID(60), type: "text", color: "#00ff00", x: 5000, y: -3, text: "Hola", fontSize: 20 },
      ],
      filters: DEFAULT_FILTERS,
    };
    const clipped = await loadImageEditor("mundo", ASSET, bloque);
    expect(clipped).toMatchObject({
      data: { doc: { annotations: [{ type: "text", x: 1200, y: 0 }] } },
    });

    mocks.single.image_edits = { source_asset_id: SOURCE, annotations: "basura", filters: {} };
    const corrupt = await loadImageEditor("mundo", ASSET, bloque);
    expect(corrupt).toMatchObject({
      status: "ok",
      data: {
        sourceAssetId: SOURCE,
        edited: true,
        doc: { annotations: [], filters: DEFAULT_FILTERS },
      },
    });
  });
});
