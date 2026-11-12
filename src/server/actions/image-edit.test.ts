import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { DEFAULT_FILTERS } from "@/lib/image-edit/schema";
import { applyImageEdit, getEditedImageInfo, revertImageEdit } from "./image-edit";

type Call = {
  table: string;
  op: string;
  payload?: unknown;
  filters: string[][];
  selected?: string;
};

const mocks = vi.hoisted(() => ({
  calls: [] as {
    table: string;
    op: string;
    payload?: unknown;
    filters: string[][];
    selected?: string;
  }[],
  rpcCalls: [] as { name: string; args: unknown }[],
  /** Resultado de las lecturas que terminan en `.maybeSingle()`, por tabla. */
  single: {} as Record<string, unknown>,
  /** Lo que devuelve la lectura de un archivo (`assets`) según su id; si no está aquí, vale `single.assets`. */
  assets: {} as Record<string, unknown>,
  /** Filas que devuelve una escritura con `.select(...)`, por «tabla.operación» (vacío: no cambió ninguna). */
  written: {} as Record<string, unknown[]>,
  /** Error de una escritura, por «tabla.operación». */
  errors: {} as Record<string, { code?: string; message?: string }>,
  rpcError: null as { code?: string; message?: string } | null,
  user: { id: "user-1" } as { id: string } | null,
  revalidatePath: vi.fn(),
  refresh: vi.fn(),
  getImageUrls: vi.fn(),
  getEditedSources: vi.fn(),
}));

// Un cliente de mentira: anota cada llamada; las lecturas dan lo configurado por tabla
function chain(table: string) {
  const call: Call = { table, op: "select", filters: [] };
  const proxy: Record<string, unknown> = {};
  mocks.calls.push(call);
  for (const op of ["insert", "update", "delete"]) {
    proxy[op] = (payload?: unknown) => {
      call.op = op;
      call.payload = payload;
      return proxy;
    };
  }
  proxy.select = (columns: string) => {
    call.selected = columns;
    return proxy;
  };
  for (const name of ["eq", "is"]) {
    proxy[name] = (column: string, value: unknown) => {
      call.filters.push([column, String(value)]);
      return proxy;
    };
  }
  proxy.maybeSingle = () => {
    const assetId = call.filters.find(([column]) => column === "id")?.[1];
    const data =
      table === "assets" && assetId !== undefined && assetId in mocks.assets
        ? mocks.assets[assetId]
        : mocks.single[table];
    return Promise.resolve({ data: data ?? null, error: null });
  };
  proxy.then = (resolve: (value: unknown) => void) => {
    const key = `${table}.${call.op}`;
    const error = mocks.errors[key] ?? null;
    resolve({ error, data: error ? null : (mocks.written[key] ?? [{ id: "fila" }]) });
  };
  return proxy;
}

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath, refresh: mocks.refresh }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: mocks.user } }) },
    from: chain,
    rpc: async (name: string, args: unknown) => {
      mocks.rpcCalls.push({ name, args });
      return { data: null, error: mocks.rpcError };
    },
  }),
}));
vi.mock("@/server/queries/assets", () => ({ getImageUrls: mocks.getImageUrls }));
vi.mock("@/server/queries/edited-assets", () => ({ getEditedSources: mocks.getEditedSources }));
vi.mock("@/server/queries/blocks", () => ({
  getPageBlocks: async () => mocks.single.blocks,
  flattenBlocks: (nodes: { children: unknown[] }[]): unknown[] =>
    nodes.flatMap((node) => [node, ...(node.children as typeof nodes)]),
}));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WORLD = ID(1);
const PAGE = ID(2);
const BLOCK = ID(3);
const MAP = ID(4);
const LAYER = ID(5);
const CURRENT = ID(10);
const NEW = ID(11);
const SOURCE = ID(12);

const bloque = { kind: "bloque", id: BLOCK, pageId: PAGE } as const;
const mapa = { kind: "mapa", id: MAP } as const;
const capa = { kind: "capa", id: LAYER } as const;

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

const baseInput = {
  worldId: WORLD,
  target: bloque,
  currentAssetId: CURRENT,
  newAssetId: NEW,
  sourceAssetId: CURRENT,
  width: 1200,
  height: 800,
  annotations: [rect],
  filters: DEFAULT_FILTERS,
};

const writes = () => mocks.calls.filter((call) => call.op !== "select");
const writeTo = (table: string, op: string) =>
  mocks.calls.find((call) => call.table === table && call.op === op);

beforeEach(() => {
  mocks.calls = [];
  mocks.rpcCalls = [];
  mocks.errors = {};
  mocks.assets = {};
  mocks.written = {};
  mocks.rpcError = null;
  mocks.user = { id: "user-1" };
  mocks.revalidatePath.mockClear();
  mocks.refresh.mockClear();
  mocks.single = {
    world_members: { role: "gm" },
    assets: { id: NEW, width: 1200, height: 800 },
    blocks: [
      {
        id: BLOCK,
        type: "image",
        content: { asset_id: CURRENT, caption: "Pie de foto" },
        children: [],
      },
    ],
    pages: { id: PAGE },
    maps: { base_asset_id: CURRENT, width: 1200, height: 800 },
    map_layers: { asset_id: CURRENT },
  };
});

describe("applyImageEdit", () => {
  test("quien no es GM recibe notAllowed y no se toca nada", async () => {
    // (la consulta filtra por rol «gm»: un jugador no devuelve fila)
    mocks.single.world_members = null;
    expect(await applyImageEdit(baseInput)).toEqual({
      ok: false,
      error: es.imageEditor.errors.notAllowed,
    });
    expect(writes()).toEqual([]);
    expect(mocks.rpcCalls).toEqual([]);
  });

  test("la comprobación de GM mira world_members por mundo, usuario y rol gm", async () => {
    await applyImageEdit(baseInput);
    const check = mocks.calls.find((call) => call.table === "world_members");
    expect(check?.filters).toEqual(
      expect.arrayContaining([
        ["world_id", WORLD],
        ["user_id", "user-1"],
        ["role", "gm"],
      ]),
    );
    // Es lo primero que se lee
    expect(mocks.calls[0]?.table).toBe("world_members");
  });

  test("quien no es miembro, o no ha iniciado sesión, recibe notAllowed", async () => {
    mocks.single.world_members = null;
    expect(await applyImageEdit(baseInput)).toMatchObject({
      ok: false,
      error: es.imageEditor.errors.notAllowed,
    });
    mocks.user = null;
    expect(await applyImageEdit(baseInput)).toMatchObject({
      ok: false,
      error: es.imageEditor.errors.notAllowed,
    });
    expect(writes()).toEqual([]);
  });

  test("401 formas: error y no se toca la base", async () => {
    const annotations = Array.from({ length: 401 }, (_, index) => ({
      ...rect,
      id: ID(1000 + index),
    }));
    expect(await applyImageEdit({ ...baseInput, annotations })).toEqual({
      ok: false,
      error: es.imageEditor.errors.invalid,
    });
    expect(mocks.calls).toEqual([]);
    expect(mocks.rpcCalls).toEqual([]);
  });

  test("anotaciones que no caben en la base: mensaje propio docTooLarge y no se toca nada", async () => {
    // 60 trazos de 2000 números pasan el esquema de Zod pero pesan más de lo que admite el CHECK de la base
    const annotations = Array.from({ length: 60 }, (_, index) => ({
      id: ID(2000 + index),
      type: "pencil",
      color: "#ff0000",
      strokeWidth: 4,
      points: Array.from({ length: 2000 }, (_, i) => 100 + (i % 600) + 0.5),
    }));
    expect(await applyImageEdit({ ...baseInput, annotations })).toEqual({
      ok: false,
      error: es.imageEditor.errors.docTooLarge,
    });
    expect(mocks.calls).toEqual([]);
    expect(mocks.rpcCalls).toEqual([]);
  });

  test.each([
    ["un id que no es UUID", { newAssetId: "no-es-uuid" }],
    ["un destino mal formado", { target: { kind: "bloque", id: BLOCK } }],
    ["medidas fuera del tope", { width: 5000 }],
    ["medidas con decimales", { height: 10.5 }],
    ["un filtro fuera de rango", { filters: { ...DEFAULT_FILTERS, brightness: 7 } }],
    ["una coordenada infinita", { annotations: [{ ...rect, x: Infinity }] }],
    [
      "un texto de 5000 letras",
      {
        annotations: [
          {
            id: ID(61),
            type: "text",
            color: "#000000",
            x: 1,
            y: 1,
            text: "a".repeat(5000),
            fontSize: 20,
          },
        ],
      },
    ],
  ])("%s: invalid sin tocar la base", async (_name, patch) => {
    expect(await applyImageEdit({ ...baseInput, ...patch } as typeof baseInput)).toEqual({
      ok: false,
      error: es.imageEditor.errors.invalid,
    });
    expect(mocks.calls).toEqual([]);
  });

  test("el destino ya no apunta a la imagen abierta: changed y no inserta", async () => {
    mocks.single.blocks = [
      { id: BLOCK, type: "image", content: { asset_id: ID(99) }, children: [] },
    ];
    expect(await applyImageEdit(baseInput)).toEqual({
      ok: false,
      error: es.imageEditor.errors.changed,
    });
    expect(writes()).toEqual([]);
    expect(mocks.rpcCalls).toEqual([]);
  });

  test("un mapa o una capa cambiados también dan changed", async () => {
    mocks.single.maps = { base_asset_id: ID(99), width: 1200, height: 800 };
    expect(await applyImageEdit({ ...baseInput, target: mapa })).toMatchObject({
      error: es.imageEditor.errors.changed,
    });
    mocks.single.map_layers = { asset_id: ID(99) };
    expect(await applyImageEdit({ ...baseInput, target: capa })).toMatchObject({
      error: es.imageEditor.errors.changed,
    });
    expect(writes()).toEqual([]);
  });

  test("un destino que no existe da notFound", async () => {
    mocks.single.blocks = [];
    expect(await applyImageEdit(baseInput)).toMatchObject({
      error: es.imageEditor.errors.notFound,
    });
    mocks.single.maps = null;
    expect(await applyImageEdit({ ...baseInput, target: mapa })).toMatchObject({
      error: es.imageEditor.errors.notFound,
    });
    expect(writes()).toEqual([]);
  });

  test("la imagen nueva con otras medidas (o que no existe) se rechaza sin insertar", async () => {
    mocks.assets[NEW] = { id: NEW, width: 1000, height: 800 };
    expect(await applyImageEdit(baseInput)).toMatchObject({
      ok: false,
      error: es.imageEditor.errors.sizeMismatch,
    });
    mocks.assets[NEW] = null;
    expect(await applyImageEdit(baseInput)).toMatchObject({
      ok: false,
      error: es.imageEditor.errors.notFound,
    });
    expect(writes()).toEqual([]);
  });

  test.each([
    ["bloque", bloque],
    ["mapa", mapa],
    ["capa", capa],
  ])(
    "%s: la imagen actual con otras medidas que la entrada, o que no existe, se rechaza sin insertar",
    async (_name, target) => {
      mocks.assets[CURRENT] = { id: CURRENT, width: 900, height: 800 };
      expect(await applyImageEdit({ ...baseInput, target })).toMatchObject({
        ok: false,
        error: es.imageEditor.errors.sizeMismatch,
      });
      mocks.assets[CURRENT] = null;
      expect(await applyImageEdit({ ...baseInput, target })).toMatchObject({
        ok: false,
        error: es.imageEditor.errors.notFound,
      });
      expect(writes()).toEqual([]);
      expect(mocks.rpcCalls).toEqual([]);
      // Se lee en ESTE mundo y sin contar las de la papelera
      const read = mocks.calls.find(
        (call) => call.table === "assets" && call.filters.some(([, v]) => v === CURRENT),
      );
      expect(read?.filters).toEqual(
        expect.arrayContaining([
          ["world_id", WORLD],
          ["deleted_at", "null"],
        ]),
      );
    },
  );

  test("la original no es la raíz de la imagen abierta: changed", async () => {
    // La imagen abierta ya es un resultado cuya original es SOURCE; el cliente dice otra
    mocks.single.image_edits = { source_asset_id: SOURCE };
    expect(await applyImageEdit({ ...baseInput, sourceAssetId: ID(98) })).toMatchObject({
      error: es.imageEditor.errors.changed,
    });
    // La imagen abierta no tiene edición: su original es ella misma
    mocks.single.image_edits = null;
    expect(await applyImageEdit({ ...baseInput, sourceAssetId: SOURCE })).toMatchObject({
      error: es.imageEditor.errors.changed,
    });
    expect(writes()).toEqual([]);
  });

  test("camino feliz de un bloque: inserta la edición y reescribe el contenido conservando el pie", async () => {
    const result = await applyImageEdit(baseInput);
    expect(result).toEqual({ ok: true });

    const insert = writeTo("image_edits", "insert");
    expect(insert?.payload).toEqual({
      asset_id: NEW,
      world_id: WORLD,
      source_asset_id: CURRENT,
      annotations: [rect],
      filters: DEFAULT_FILTERS,
      width: 1200,
      height: 800,
    });
    expect(mocks.rpcCalls).toEqual([
      {
        name: "apply_block_ops",
        args: {
          p_page_id: PAGE,
          p_ops: [
            {
              op: "update",
              id: BLOCK,
              content: { asset_id: NEW, caption: "Pie de foto" },
            },
          ],
        },
      },
    ]);
    expect(writeTo("image_edits", "delete")).toBeUndefined();
  });

  test("inserta las anotaciones ya recortadas a la imagen", async () => {
    const outside = { ...rect, x: 5000, y: -10, width: 10, height: 10 };
    await applyImageEdit({ ...baseInput, annotations: [outside] });
    const row = writeTo("image_edits", "insert")?.payload as {
      annotations: { x: number; y: number }[];
    };
    expect(row.annotations[0]).toMatchObject({ x: 1200, y: 0 });
  });

  test("camino feliz de un mapa: cambia base_asset_id sin tocar el tamaño", async () => {
    const result = await applyImageEdit({ ...baseInput, target: mapa });
    expect(result).toEqual({ ok: true });
    const update = writeTo("maps", "update");
    expect(update?.payload).toEqual({ base_asset_id: NEW });
    expect(update?.filters).toContainEqual(["id", MAP]);
    // Solo si el mapa sigue usando la imagen abierta
    expect(update?.filters).toContainEqual(["base_asset_id", CURRENT]);
    expect(update?.selected).toBe("id");
    expect(mocks.rpcCalls).toEqual([]);
  });

  test("un mapa cuyo tamaño no coincide con la imagen nueva se rechaza sin insertar", async () => {
    mocks.single.maps = { base_asset_id: CURRENT, width: 2000, height: 1000 };
    expect(await applyImageEdit({ ...baseInput, target: mapa })).toMatchObject({
      error: es.imageEditor.errors.sizeMismatch,
    });
    expect(writes()).toEqual([]);
  });

  test("camino feliz de una capa: cambia el asset_id de la capa", async () => {
    const result = await applyImageEdit({ ...baseInput, target: capa });
    expect(result).toEqual({ ok: true });
    const update = writeTo("map_layers", "update");
    expect(update?.payload).toEqual({ asset_id: NEW });
    expect(update?.filters).toContainEqual(["id", LAYER]);
    // Solo si la capa sigue usando la imagen abierta
    expect(update?.filters).toContainEqual(["asset_id", CURRENT]);
    expect(update?.selected).toBe("id");
  });

  test("termina con refresh y revalida la página, la lista de mapas y cada mapa", async () => {
    await applyImageEdit(baseInput);
    expect(mocks.refresh).toHaveBeenCalled();
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/w/[worldSlug]/p/[pageId]", "page");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/w/[worldSlug]/mapas", "page");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/w/[worldSlug]/mapas/[mapId]", "page");
  });

  test.each([
    ["un mapa", mapa, "maps"],
    ["una capa", capa, "map_layers"],
  ])(
    "%s: si el update afecta 0 filas (cambio concurrente) borra la edición nueva y da changed",
    async (_name, target, table) => {
      mocks.written[`${table}.update`] = [];
      const result = await applyImageEdit({ ...baseInput, target });
      expect(result).toEqual({ ok: false, error: es.imageEditor.errors.changed });
      const removed = writeTo("image_edits", "delete");
      expect(removed?.filters).toContainEqual(["asset_id", NEW]);
      expect(mocks.refresh).not.toHaveBeenCalled();
    },
  );

  test("si el borrado de compensación también falla, se devuelve el error ORIGINAL", async () => {
    mocks.written["maps.update"] = [];
    mocks.errors["image_edits.delete"] = { code: "XX000", message: "boom" };
    expect(await applyImageEdit({ ...baseInput, target: mapa })).toEqual({
      ok: false,
      error: es.imageEditor.errors.changed,
    });
    expect(writeTo("image_edits", "delete")).toBeDefined();

    mocks.rpcError = { code: "42501", message: "no" };
    expect(await applyImageEdit(baseInput)).toEqual({
      ok: false,
      error: es.imageEditor.errors.notAllowed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("si la RPC del bloque falla borra la edición nueva y traduce el error", async () => {
    mocks.rpcError = { code: "42501", message: "no" };
    expect(await applyImageEdit(baseInput)).toEqual({
      ok: false,
      error: es.imageEditor.errors.notAllowed,
    });
    expect(writeTo("image_edits", "delete")?.filters).toContainEqual(["asset_id", NEW]);

    mocks.calls = [];
    mocks.rpcError = { code: "XX000", message: "boom" };
    expect(await applyImageEdit(baseInput)).toEqual({
      ok: false,
      error: es.imageEditor.errors.generic,
    });
    expect(writeTo("image_edits", "delete")).toBeDefined();
  });

  test("si falla el insert de la edición no se mueve el apuntador", async () => {
    mocks.errors["image_edits.insert"] = { code: "23514", message: "no coincide" };
    const result = await applyImageEdit({ ...baseInput, target: mapa });
    expect(result).toMatchObject({ ok: false });
    expect(writeTo("maps", "update")).toBeUndefined();
    expect(writeTo("image_edits", "delete")).toBeUndefined();
  });

  test("el insert denegado por RLS (42501) es notAllowed", async () => {
    mocks.errors["image_edits.insert"] = { code: "42501", message: "rls" };
    expect(await applyImageEdit(baseInput)).toEqual({
      ok: false,
      error: es.imageEditor.errors.notAllowed,
    });
  });
});

describe("revertImageEdit", () => {
  const input = { worldId: WORLD, target: bloque, currentAssetId: CURRENT };

  beforeEach(() => {
    mocks.single.image_edits = { source_asset_id: SOURCE };
    mocks.assets[CURRENT] = { id: CURRENT, width: 1200, height: 800 };
    mocks.assets[SOURCE] = { id: SOURCE, width: 1200, height: 800 };
  });

  test("quien no es GM recibe notAllowed", async () => {
    // (la consulta filtra por rol «gm»: un jugador no devuelve fila)
    mocks.single.world_members = null;
    expect(await revertImageEdit(input)).toEqual({
      ok: false,
      error: es.imageEditor.errors.notAllowed,
    });
    expect(writes()).toEqual([]);
    expect(mocks.rpcCalls).toEqual([]);
  });

  test("entrada mal formada: invalid", async () => {
    expect(await revertImageEdit({ ...input, currentAssetId: "x" })).toMatchObject({
      error: es.imageEditor.errors.invalid,
    });
    expect(mocks.calls).toEqual([]);
  });

  test("sin fila de edición: error", async () => {
    mocks.single.image_edits = null;
    expect(await revertImageEdit(input)).toEqual({
      ok: false,
      error: es.imageEditor.errors.notFound,
    });
    expect(writes()).toEqual([]);
    expect(mocks.rpcCalls).toEqual([]);
  });

  test("el destino ya no apunta a la imagen actual: changed", async () => {
    mocks.single.blocks = [
      { id: BLOCK, type: "image", content: { asset_id: ID(99) }, children: [] },
    ];
    expect(await revertImageEdit(input)).toMatchObject({ error: es.imageEditor.errors.changed });
    expect(mocks.rpcCalls).toEqual([]);
  });

  test("bloque: reapunta a la original conservando el pie, sin borrar filas", async () => {
    expect(await revertImageEdit(input)).toEqual({ ok: true });
    expect(mocks.rpcCalls).toEqual([
      {
        name: "apply_block_ops",
        args: {
          p_page_id: PAGE,
          p_ops: [
            { op: "update", id: BLOCK, content: { asset_id: SOURCE, caption: "Pie de foto" } },
          ],
        },
      },
    ]);
    expect(writes()).toEqual([]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/w/[worldSlug]/p/[pageId]", "page");
  });

  test("mapa: reapunta base_asset_id a la original, solo si sigue en la imagen actual", async () => {
    expect(await revertImageEdit({ ...input, target: mapa })).toEqual({ ok: true });
    const update = writeTo("maps", "update");
    expect(update?.payload).toEqual({ base_asset_id: SOURCE });
    expect(update?.filters).toContainEqual(["base_asset_id", CURRENT]);
  });

  test.each([
    ["bloque", bloque],
    ["mapa", mapa],
    ["capa", capa],
  ])("%s: la original con otras medidas que la actual no se aplica", async (_name, target) => {
    mocks.assets[SOURCE] = { id: SOURCE, width: 900, height: 800 };
    expect(await revertImageEdit({ ...input, target })).toMatchObject({
      ok: false,
      error: es.imageEditor.errors.sizeMismatch,
    });
    expect(writes()).toEqual([]);
    expect(mocks.rpcCalls).toEqual([]);
  });

  test.each([
    ["bloque", bloque],
    ["mapa", mapa],
    ["capa", capa],
  ])("%s: la original borrada o inexistente (o la actual) da notFound", async (_name, target) => {
    mocks.assets[SOURCE] = null;
    expect(await revertImageEdit({ ...input, target })).toEqual({
      ok: false,
      error: es.imageEditor.errors.notFound,
    });
    mocks.assets[SOURCE] = { id: SOURCE, width: 1200, height: 800 };
    mocks.assets[CURRENT] = null;
    expect(await revertImageEdit({ ...input, target })).toEqual({
      ok: false,
      error: es.imageEditor.errors.notFound,
    });
    expect(writes()).toEqual([]);
    expect(mocks.rpcCalls).toEqual([]);
    // Se lee en ESTE mundo y sin contar las de la papelera
    const read = mocks.calls.find(
      (call) => call.table === "assets" && call.filters.some(([, v]) => v === SOURCE),
    );
    expect(read?.filters).toEqual(
      expect.arrayContaining([
        ["world_id", WORLD],
        ["deleted_at", "null"],
      ]),
    );
  });

  test("capa: reapunta asset_id de la capa solo si sigue en la actual; 0 filas es changed", async () => {
    expect(await revertImageEdit({ ...input, target: capa })).toEqual({ ok: true });
    const update = writeTo("map_layers", "update");
    expect(update?.payload).toEqual({ asset_id: SOURCE });
    expect(update?.filters).toContainEqual(["asset_id", CURRENT]);

    mocks.written["map_layers.update"] = [];
    expect(await revertImageEdit({ ...input, target: capa })).toEqual({
      ok: false,
      error: es.imageEditor.errors.changed,
    });
  });
});

describe("getEditedImageInfo", () => {
  test("devuelve las URLs y las medidas de una imagen que la sesión puede ver", async () => {
    mocks.getImageUrls.mockResolvedValue({
      [NEW]: { url: "http://x/u", thumbUrl: "http://x/t", width: 1200, height: 800 },
    });
    mocks.getEditedSources.mockResolvedValue({ [NEW]: SOURCE });
    expect(await getEditedImageInfo(NEW)).toEqual({
      url: "http://x/u",
      thumbUrl: "http://x/t",
      width: 1200,
      height: 800,
      sourceAssetId: SOURCE,
    });
    expect(mocks.getImageUrls).toHaveBeenCalledWith([NEW]);
    expect(mocks.getEditedSources).toHaveBeenCalledWith([NEW]);
  });

  test("una imagen que no salió de una edición (la original) lleva sourceAssetId null", async () => {
    mocks.getImageUrls.mockResolvedValue({
      [SOURCE]: { url: "http://x/u", thumbUrl: "http://x/t", width: 1200, height: 800 },
    });
    mocks.getEditedSources.mockResolvedValue({});
    expect(await getEditedImageInfo(SOURCE)).toMatchObject({ sourceAssetId: null });
  });

  test("null si no hay URL (la sesión no la ve) o faltan las medidas", async () => {
    mocks.getImageUrls.mockResolvedValue({});
    expect(await getEditedImageInfo(NEW)).toBeNull();
    mocks.getImageUrls.mockResolvedValue({
      [NEW]: { url: "u", thumbUrl: "t", width: null, height: 800 },
    });
    expect(await getEditedImageInfo(NEW)).toBeNull();
  });

  test("un id que no es UUID no llega a la consulta", async () => {
    mocks.getImageUrls.mockClear();
    expect(await getEditedImageInfo("no-es-uuid")).toBeNull();
    expect(mocks.getImageUrls).not.toHaveBeenCalled();
  });
});
