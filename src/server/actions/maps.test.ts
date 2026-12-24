import { beforeEach, describe, expect, test, vi } from "vitest";
import type { PinInput } from "@/lib/maps/schema";
import {
  addLayer,
  addPin,
  createMap,
  deleteLayer,
  deleteMap,
  deletePin,
  loadMapEmbed,
  setMapVisibility,
  updateLayer,
  updateMap,
  updatePin,
} from "./maps";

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
  /** Las filas que devuelve un UPDATE o DELETE con `.select("id")` (vacío: no cambió ninguna). */
  data: [{ id: "fila" }] as { id: string }[],
  error: null as { code?: string; message?: string } | null,
  /** ¿El mapa que se borra es de un atlas? Entonces lo borra `delete_atlas_map`. */
  inAtlas: false,
  revalidatePath: vi.fn(),
  refresh: vi.fn(),
  getMapData: vi.fn(),
  getWorldContext: vi.fn(),
  getFogForViewer: vi.fn(),
}));

// Un cliente de mentira: anota cada escritura y devuelve el error configurado
function chain(table: string) {
  const call: Call = { table, op: "", filters: [] };
  const proxy: Record<string, unknown> = {};
  for (const op of ["insert", "update", "delete"]) {
    proxy[op] = (payload?: unknown) => {
      call.op = op;
      call.payload = payload;
      mocks.calls.push(call);
      return proxy;
    };
  }
  proxy.eq = (column: string, value: unknown) => {
    call.filters.push([column, String(value)]);
    return proxy;
  };
  proxy.select = (columns: string) => {
    call.selected = columns;
    return proxy;
  };
  proxy.then = (resolve: (value: unknown) => void) =>
    resolve({ error: mocks.error, data: mocks.error ? null : mocks.data });
  return proxy;
}

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath, refresh: mocks.refresh }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    from: chain,
    rpc: async () => ({ data: mocks.inAtlas, error: null }),
  }),
}));
vi.mock("@/server/queries/maps", () => ({ getMapData: mocks.getMapData }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/queries/map-fog", () => ({ getFogForViewer: mocks.getFogForViewer }));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WORLD = ID(1);
const MAP = ID(2);
const LAYER = ID(3);
const PIN = ID(4);
const PAGE = ID(5);
const ASSET = ID(6);

const validPin: PinInput = {
  layerId: null,
  x: 100,
  y: 50,
  label: "Torre",
  icon: "castle",
  color: "red",
  targetPageId: null,
  targetMapId: null,
};

beforeEach(() => {
  mocks.calls = [];
  mocks.error = null;
  mocks.data = [{ id: "fila" }];
  mocks.revalidatePath.mockClear();
  mocks.refresh.mockClear();
  mocks.getMapData.mockReset();
  mocks.getWorldContext.mockReset();
  mocks.getFogForViewer.mockReset();
});

describe("createMap", () => {
  const input = {
    worldId: WORLD,
    name: "  Valdoria ",
    baseAssetId: ASSET,
    width: 2000,
    height: 1000,
  };

  test("crea el mapa sin enviar la visibilidad (nace oculto) y devuelve su id", async () => {
    const result = await createMap(input);
    expect(result).toMatchObject({ ok: true, error: null });
    expect(mocks.calls).toHaveLength(1);
    const [call] = mocks.calls;
    expect(call).toMatchObject({ table: "maps", op: "insert" });
    const row = call?.payload as Record<string, unknown>;
    expect(row).toMatchObject({
      world_id: WORLD,
      name: "Valdoria",
      base_asset_id: ASSET,
      width: 2000,
      height: 1000,
    });
    expect(row).not.toHaveProperty("visibility");
    expect(row).not.toHaveProperty("visible_to");
    expect(result).toHaveProperty("mapId", row.id);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/w/[worldSlug]/mapas", "page");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/w/[worldSlug]/mapas/[mapId]", "page");
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["nombre vacío", { name: "   " }],
    ["nombre larguísimo", { name: "x".repeat(121) }],
    ["mundo que no es uuid", { worldId: "mundo" }],
    ["imagen que no es uuid", { baseAssetId: "imagen" }],
    ["ancho cero", { width: 0 }],
    ["ancho fraccionario", { width: 10.5 }],
    ["alto por encima de 8000", { height: 8001 }],
    ["ancho NaN", { width: Number.NaN }],
  ])("rechaza %s sin tocar la base", async (_name, change) => {
    const result = await createMap({ ...input, ...change });
    expect(result.error).toEqual(expect.any(String));
    expect(result.ok).toBe(false);
    expect(mocks.calls).toEqual([]);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  test("un error de la base pasa por fail y no revalida", async () => {
    mocks.error = { code: "42501" };
    const result = await createMap(input);
    expect(result).toMatchObject({ ok: false, error: "Solo el GM del mundo puede hacer esto." });
    expect(result).not.toHaveProperty("mapId");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("updateMap", () => {
  test("cambia solo lo que se manda", async () => {
    const result = await updateMap(MAP, { name: "Nuevo", expansionId: ID(7) });
    expect(result.error).toBeNull();
    expect(mocks.calls[0]).toMatchObject({
      table: "maps",
      op: "update",
      payload: { name: "Nuevo", expansion_id: ID(7) },
      filters: [["id", MAP]],
    });
  });

  test("pageId: null limpia la página asociada, y expansionId: null la expansión", async () => {
    await updateMap(MAP, { pageId: null, expansionId: null });
    expect(mocks.calls[0]?.payload).toEqual({ page_id: null, expansion_id: null });
  });

  test("cambiar la imagen base manda las medidas nuevas", async () => {
    await updateMap(MAP, { baseAssetId: ASSET, width: 300, height: 200 });
    expect(mocks.calls[0]?.payload).toEqual({ base_asset_id: ASSET, width: 300, height: 200 });
  });

  test.each([
    ["id que no es uuid", "x", { name: "A" }],
    ["sin cambios", MAP, {}],
    ["nombre vacío", MAP, { name: " " }],
    ["página que no es uuid", MAP, { pageId: "x" }],
    ["ancho negativo", MAP, { width: -1 }],
  ])("rechaza %s sin tocar la base", async (_name, id, change) => {
    const result = await updateMap(id, change);
    expect(result.error).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });

  test("un pin fuera del nuevo tamaño (23514) se explica en español", async () => {
    mocks.error = { code: "23514", message: "Hay pines fuera del nuevo tamaño del mapa" };
    const result = await updateMap(MAP, { width: 10 });
    expect(result.error).toBe("El pin tiene que caer dentro de la imagen del mapa.");
  });

  test("las medidas que no coinciden con la imagen (23514) se explican", async () => {
    mocks.error = {
      code: "23514",
      message: "El tamaño del mapa (1 × 1) no coincide con el de su imagen (2 × 2)",
    };
    expect((await updateMap(MAP, { width: 1, height: 1 })).error).toBe(
      "El tamaño del mapa no coincide con el de su imagen.",
    );
  });
});

describe("deleteMap", () => {
  test("borra el mapa (la cascada borra capas y pines)", async () => {
    const result = await deleteMap(MAP);
    expect(result.error).toBeNull();
    expect(mocks.calls[0]).toMatchObject({ table: "maps", op: "delete", filters: [["id", MAP]] });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/w/[worldSlug]/mapas", "page");
  });

  test("uno del atlas lo borra la función que avisa, y refresca igual", async () => {
    mocks.inAtlas = true;
    const result = await deleteMap(MAP);
    mocks.inAtlas = false;
    expect(result.ok).toBe(true);
    expect(mocks.calls).toEqual([]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/w/[worldSlug]/mapas", "page");
  });

  test("un id inválido no toca la base", async () => {
    expect((await deleteMap("x")).error).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });
});

describe("capas", () => {
  const input = { worldId: WORLD, mapId: MAP, name: " Rutas ", assetId: ASSET, position: "a0" };

  test("addLayer crea la capa sin visibilidad y devuelve su id", async () => {
    const result = await addLayer(input);
    expect(result).toMatchObject({ ok: true, error: null });
    const row = mocks.calls[0]?.payload as Record<string, unknown>;
    expect(mocks.calls[0]).toMatchObject({ table: "map_layers", op: "insert" });
    expect(row).toMatchObject({
      world_id: WORLD,
      map_id: MAP,
      name: "Rutas",
      asset_id: ASSET,
      position: "a0",
    });
    expect(row).not.toHaveProperty("visibility");
    expect(result).toHaveProperty("layerId", row.id);
  });

  test.each([
    ["nombre vacío", { name: "" }],
    ["nombre de más de 60", { name: "x".repeat(61) }],
    ["mapa que no es uuid", { mapId: "x" }],
    ["imagen que no es uuid", { assetId: "x" }],
    ["posición vacía", { position: "" }],
    ["posición con basura", { position: "a0 !!" }],
    ["mundo que no es uuid", { worldId: "x" }],
  ])("addLayer rechaza %s sin tocar la base", async (_name, change) => {
    expect((await addLayer({ ...input, ...change })).error).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });

  test("pasar de 12 capas (23514 del disparador) se explica con el número", async () => {
    mocks.error = { code: "23514", message: "Un mapa tiene como máximo 12 capas" };
    expect((await addLayer(input)).error).toBe("Un mapa tiene como máximo 12 capas.");
  });

  test("una imagen de otro mundo (23503 de asset_id) se explica", async () => {
    mocks.error = {
      code: "23503",
      message:
        'insert or update on table "map_layers" violates foreign key constraint "map_layers_asset_id_world_id_fkey"',
    };
    expect((await addLayer(input)).error).toBe("El destino o la imagen no es de este mundo.");
  });

  test("updateLayer cambia nombre, opacidad y posición", async () => {
    await updateLayer(LAYER, { name: "Nombres", opacity: 0.4, position: "a1" });
    expect(mocks.calls[0]).toMatchObject({
      table: "map_layers",
      op: "update",
      payload: { name: "Nombres", opacity: 0.4, position: "a1" },
      filters: [["id", LAYER]],
    });
  });

  test("updateLayer con solo la opacidad no reinicia el resto", async () => {
    await updateLayer(LAYER, { opacity: 0 });
    expect(mocks.calls[0]?.payload).toEqual({ opacity: 0 });
  });

  test("updateLayer con assetId cambia asset_id (F9a: la capa editada)", async () => {
    await updateLayer(LAYER, { assetId: ASSET });
    expect(mocks.calls[0]).toMatchObject({
      table: "map_layers",
      op: "update",
      payload: { asset_id: ASSET },
      filters: [["id", LAYER]],
      selected: "id",
    });
  });

  test("updateLayer rechaza un assetId que no es UUID sin tocar la base", async () => {
    expect((await updateLayer(LAYER, { assetId: "no-es-uuid" })).error).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });

  test.each([
    ["opacidad mayor que 1", { opacity: 1.1 }],
    ["opacidad negativa", { opacity: -0.1 }],
    ["opacidad NaN", { opacity: Number.NaN }],
    ["nombre vacío", { name: " " }],
    ["sin cambios", {}],
  ])("updateLayer rechaza %s sin tocar la base", async (_name, change) => {
    expect((await updateLayer(LAYER, change)).error).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });

  test("deleteLayer borra por id y rechaza ids inválidos", async () => {
    await deleteLayer(LAYER);
    expect(mocks.calls[0]).toMatchObject({
      table: "map_layers",
      op: "delete",
      filters: [["id", LAYER]],
    });
    mocks.calls = [];
    expect((await deleteLayer("x")).error).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });
});

describe("pines", () => {
  const input = { worldId: WORLD, mapId: MAP, ...validPin };

  test("addPin crea el pin sin visibilidad y devuelve su id", async () => {
    const result = await addPin({ ...input, targetPageId: PAGE, icon: "page" });
    expect(result).toMatchObject({ ok: true, error: null });
    const row = mocks.calls[0]?.payload as Record<string, unknown>;
    expect(mocks.calls[0]).toMatchObject({ table: "map_pins", op: "insert" });
    expect(row).toMatchObject({
      world_id: WORLD,
      map_id: MAP,
      layer_id: null,
      x: 100,
      y: 50,
      label: "Torre",
      icon: "page",
      color: "red",
      target_page_id: PAGE,
      target_map_id: null,
    });
    expect(row).not.toHaveProperty("visibility");
    expect(result).toHaveProperty("pinId", row.id);
  });

  test.each([
    ["x NaN", { x: Number.NaN }],
    ["x negativa", { x: -1 }],
    ["y fuera de todo mapa", { y: 8001 }],
    ["x infinita", { x: Number.POSITIVE_INFINITY }],
    ["ícono desconocido", { icon: "dragon" }],
    ["color desconocido", { color: "fucsia" }],
    ["etiqueta de más de 80", { label: "x".repeat(81) }],
    ["capa que no es uuid", { layerId: "x" }],
    ["página y mapa a la vez", { targetPageId: PAGE, targetMapId: MAP }],
    ["mapa que no es uuid", { mapId: "x" }],
    ["mundo que no es uuid", { worldId: "x" }],
  ])("addPin rechaza %s sin tocar la base", async (_name, change) => {
    const result = await addPin({ ...input, ...change } as never);
    expect(result.error).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });

  const fk = (constraint: string) => ({
    code: "23503",
    message: `insert or update on table "map_pins" violates foreign key constraint "${constraint}"`,
  });

  test("un destino de otro mundo (23503 de target_page_id) se explica", async () => {
    mocks.error = fk("map_pins_target_page_id_world_id_fkey");
    const result = await addPin({ ...input, targetPageId: PAGE });
    expect(result.error).toBe("El destino o la imagen no es de este mundo.");
    expect(result).not.toHaveProperty("pinId");
  });

  test("una capa de otro mapa (23503 de layer_id) tiene su propio mensaje", async () => {
    mocks.error = fk("map_pins_layer_id_map_id_fkey");
    expect((await addPin({ ...input, layerId: LAYER })).error).toBe("La capa no es de este mapa.");
  });

  test("un 23503 que no se reconoce da un aviso neutral", async () => {
    mocks.error = { code: "23503" };
    expect((await addPin(input)).error).toBe("El destino, la capa o la imagen no es válido.");
  });

  test("pasar de 300 pines se explica con el número", async () => {
    mocks.error = { code: "23514", message: "Un mapa tiene como máximo 300 pines" };
    expect((await addPin(input)).error).toBe("Un mapa tiene como máximo 300 pines.");
  });

  test("un pin fuera de la imagen (23514 del disparador) se explica", async () => {
    mocks.error = {
      code: "23514",
      message: "El pin tiene que caer dentro de la imagen del mapa (10 × 10)",
    };
    expect((await addPin(input)).error).toBe("El pin tiene que caer dentro de la imagen del mapa.");
  });

  test("un 23514 sin explicación conocida es el aviso genérico de datos", async () => {
    mocks.error = { code: "23514", message: "new row violates check constraint" };
    expect((await addPin(input)).error).toBe("Revisa los datos: alguno no es válido.");
  });

  test("updatePin cambia solo lo que se manda", async () => {
    await updatePin(PIN, { x: 5, label: "Otra", layerId: null });
    expect(mocks.calls[0]).toMatchObject({
      table: "map_pins",
      op: "update",
      payload: { x: 5, label: "Otra", layer_id: null },
      filters: [["id", PIN]],
    });
  });

  test("poner un destino de página libera el de mapa (y al revés)", async () => {
    await updatePin(PIN, { targetPageId: PAGE });
    expect(mocks.calls[0]?.payload).toEqual({ target_page_id: PAGE, target_map_id: null });
    mocks.calls = [];
    await updatePin(PIN, { targetMapId: MAP });
    expect(mocks.calls[0]?.payload).toEqual({ target_map_id: MAP, target_page_id: null });
    mocks.calls = [];
    await updatePin(PIN, { targetPageId: null, targetMapId: null });
    expect(mocks.calls[0]?.payload).toEqual({ target_page_id: null, target_map_id: null });
  });

  test.each([
    ["sin cambios", {}],
    ["y negativa", { y: -3 }],
    ["x NaN", { x: Number.NaN }],
    ["color inválido", { color: "x" }],
    ["página y mapa a la vez", { targetPageId: PAGE, targetMapId: MAP }],
  ])("updatePin rechaza %s sin tocar la base", async (_name, change) => {
    expect((await updatePin(PIN, change as never)).error).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });

  test("updatePin con un id inválido no toca la base", async () => {
    expect((await updatePin("x", { x: 1 })).error).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });

  test("deletePin borra por id", async () => {
    await deletePin(PIN);
    expect(mocks.calls[0]).toMatchObject({
      table: "map_pins",
      op: "delete",
      filters: [["id", PIN]],
    });
    mocks.calls = [];
    expect((await deletePin("x")).error).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });
});

describe("setMapVisibility", () => {
  test("custom manda visible_to", async () => {
    const result = await setMapVisibility("map", MAP, { visibility: "custom", visibleTo: [ID(8)] });
    expect(result.error).toBeNull();
    expect(mocks.calls[0]).toMatchObject({
      table: "maps",
      op: "update",
      payload: { visibility: "custom", visible_to: [ID(8)] },
      filters: [["id", MAP]],
    });
  });

  test.each([
    ["gm", "layer", "map_layers"],
    ["all", "pin", "map_pins"],
  ] as const)("%s manda visible_to vacío (%s)", async (visibility, target, table) => {
    await setMapVisibility(target, LAYER, { visibility, visibleTo: [ID(8)] });
    expect(mocks.calls[0]).toMatchObject({
      table,
      payload: { visibility, visible_to: [] },
    });
  });

  test("rechaza un target desconocido sin tocar la base", async () => {
    const result = await setMapVisibility("page" as never, MAP, {
      visibility: "all",
      visibleTo: [],
    });
    expect(result.error).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });

  test.each([
    ["private", { visibility: "private", visibleTo: [] }],
    ["audiencia que no es uuid", { visibility: "custom", visibleTo: ["x"] }],
    ["nada", undefined],
  ])("rechaza %s sin tocar la base", async (_name, input) => {
    expect((await setMapVisibility("map", MAP, input)).error).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });

  test("un id inválido no toca la base", async () => {
    expect(
      (await setMapVisibility("map", "x", { visibility: "all", visibleTo: [] })).error,
    ).toEqual(expect.any(String));
    expect(mocks.calls).toEqual([]);
  });

  test("un 23514 (audiencias de otro mundo) y un error de la base se traducen", async () => {
    mocks.error = {
      code: "23514",
      message: "Las audiencias deben ser campañas, partidas o personajes de este mundo",
    };
    expect(
      (await setMapVisibility("map", MAP, { visibility: "custom", visibleTo: [ID(8)] })).error,
    ).toBe("Revisa los datos: alguno no es válido.");
    mocks.error = { code: "XX000" };
    expect((await setMapVisibility("map", MAP, { visibility: "all", visibleTo: [] })).error).toBe(
      "Algo salió mal. Prueba otra vez en unos segundos.",
    );
  });
});

describe("loadMapEmbed", () => {
  test("devuelve el mapa y la niebla de quien mira", async () => {
    const data = { id: MAP, name: "Valdoria" };
    const world = { id: WORLD, slug: "mundo" };
    const fog = { fog: null, editable: null, reason: null };
    mocks.getMapData.mockResolvedValue(data);
    mocks.getWorldContext.mockResolvedValue(world);
    mocks.getFogForViewer.mockResolvedValue(fog);
    const result = await loadMapEmbed("mundo", MAP);
    expect(result).toEqual({ data, fog });
    expect(result?.data).toBe(data);
    expect(mocks.getMapData).toHaveBeenCalledWith("mundo", MAP);
    expect(mocks.getWorldContext).toHaveBeenCalledWith("mundo");
    expect(mocks.getFogForViewer).toHaveBeenCalledWith(world, MAP);
  });

  test("devuelve null si el mapa no se ve, sin pedir la niebla", async () => {
    mocks.getMapData.mockResolvedValue(null);
    expect(await loadMapEmbed("mundo", MAP)).toBeNull();
    expect(mocks.getFogForViewer).not.toHaveBeenCalled();
  });

  test("si la niebla falla, el mapa visible se devuelve igual (sin niebla y con failed)", async () => {
    const data = { id: MAP, name: "Valdoria" };
    mocks.getMapData.mockResolvedValue(data);
    mocks.getWorldContext.mockResolvedValue({ id: WORLD, slug: "mundo" });
    mocks.getFogForViewer.mockRejectedValue(new Error("boom"));
    expect(await loadMapEmbed("mundo", MAP)).toEqual({
      data,
      fog: { fog: null, editable: null, reason: null, failed: true },
    });
  });

  test("devuelve null si el mundo no se puede leer", async () => {
    mocks.getMapData.mockResolvedValue({ id: MAP });
    mocks.getWorldContext.mockResolvedValue(null);
    expect(await loadMapEmbed("mundo", MAP)).toBeNull();
    expect(mocks.getFogForViewer).not.toHaveBeenCalled();
  });
});

describe("update y delete que no cambian ninguna fila", () => {
  const visibility = { visibility: "all", visibleTo: [] };
  const actions: [string, string, () => Promise<{ ok: boolean; error: string | null }>][] = [
    ["updateMap", "maps", () => updateMap(MAP, { name: "Nuevo" })],
    ["deleteMap", "maps", () => deleteMap(MAP)],
    ["updateLayer", "map_layers", () => updateLayer(LAYER, { opacity: 0.5 })],
    ["deleteLayer", "map_layers", () => deleteLayer(LAYER)],
    ["updatePin", "map_pins", () => updatePin(PIN, { x: 1 })],
    ["deletePin", "map_pins", () => deletePin(PIN)],
    ["setMapVisibility (mapa)", "maps", () => setMapVisibility("map", MAP, visibility)],
    ["setMapVisibility (capa)", "map_layers", () => setMapVisibility("layer", LAYER, visibility)],
    ["setMapVisibility (pin)", "map_pins", () => setMapVisibility("pin", PIN, visibility)],
  ];

  test.each(actions)("%s: sin filas cambiadas es un error, no ok", async (_name, table, run) => {
    mocks.data = [];
    const result = await run();
    expect(result).toEqual({
      ok: false,
      error: "No se pudo: el elemento ya no existe o no tienes permiso para cambiarlo.",
    });
    expect(mocks.calls[0]).toMatchObject({ table, selected: "id" });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test.each(actions)(
    "%s: con una fila cambiada sale bien y refresca",
    async (_name, table, run) => {
      mocks.data = [{ id: "fila" }];
      expect(await run()).toEqual({ ok: true, error: null });
      expect(mocks.calls[0]).toMatchObject({ table, selected: "id" });
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/w/[worldSlug]/mapas", "page");
    },
  );

  test.each(actions)(
    "%s: un error de la base sigue ganando a las filas",
    async (_name, _table, run) => {
      mocks.error = { code: "42501" };
      expect(await run()).toMatchObject({
        ok: false,
        error: "Solo el GM del mundo puede hacer esto.",
      });
    },
  );
});
