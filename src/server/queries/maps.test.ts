import { beforeEach, describe, expect, test, vi } from "vitest";
import { getMapData, getMapEditedFlags, getMapGmInfo, getMapList } from "./maps";

const mocks = vi.hoisted(() => ({
  /** Resultado de las consultas que terminan en `.maybeSingle()`, por tabla. */
  single: {} as Record<string, unknown>,
  /** Resultado de las consultas que se esperan como lista, por tabla. */
  rows: {} as Record<string, unknown[]>,
  rpc: { data: null as unknown, error: null as unknown },
  calls: [] as string[][],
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
  for (const name of ["select", "eq", "in", "order", "is"]) proxy[name] = handler(name);
  proxy.maybeSingle = () => Promise.resolve({ data: mocks.single[table] ?? null });
  proxy.then = (resolve: (value: unknown) => void) => resolve({ data: mocks.rows[table] ?? [] });
  return proxy;
}

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    from: chain,
    rpc: async (name: string, args: unknown) => {
      mocks.calls.push(["rpc", name, JSON.stringify(args)]);
      return mocks.rpc;
    },
  }),
}));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WORLD = ID(1);
const MAP = ID(2);
const LAYER_A = ID(10);
const LAYER_B = ID(11);
const PAGE_OK = ID(20);
const PAGE_SECRET = ID(21);
const MAP_OK = ID(30);
const MAP_SECRET = ID(31);
const SECRET_TITLE = "Cripta del Rey Sin Nombre";
const SECRET_MAP_NAME = "Laberinto Prohibido";

const mapRow = {
  id: MAP,
  world_id: WORLD,
  name: "Valdoria",
  page_id: null,
  base_asset_id: ID(40),
  width: 2000,
  height: 1000,
  expansion_id: null,
};

const pin = (n: number, extra: Record<string, unknown> = {}) => ({
  id: ID(100 + n),
  layer_id: null,
  x: 10 * n,
  y: 5 * n,
  label: `Pin ${n}`,
  icon: "castle",
  color: "red",
  target_page_id: null,
  target_map_id: null,
  ...extra,
});

function calledWith(table: string, name: string, ...args: string[]) {
  return mocks.calls.some(
    (call) =>
      call[0] === table && call[1] === name && args.every((arg, index) => call[2 + index] === arg),
  );
}

beforeEach(() => {
  mocks.single = { worlds: { id: WORLD }, maps: mapRow };
  mocks.rows = {};
  mocks.rpc = { data: null, error: null };
  mocks.calls = [];
});

describe("getMapData", () => {
  test("un mapa que RLS no deja ver es null", async () => {
    mocks.single.maps = null;
    expect(await getMapData("mundo", MAP)).toBeNull();
  });

  test("un mundo que no existe es null y no consulta el mapa", async () => {
    mocks.single.worlds = null;
    expect(await getMapData("nada", MAP)).toBeNull();
    expect(mocks.calls.some((call) => call[0] === "maps")).toBe(false);
  });

  test("un id que no es uuid es null sin tocar la base", async () => {
    expect(await getMapData("mundo", "no-soy-uuid")).toBeNull();
    expect(mocks.calls).toEqual([]);
  });

  test("las consultas piden columnas explícitas (nunca las de visibilidad) y filtran por mundo", async () => {
    await getMapData("mundo", MAP);
    const selects = mocks.calls.filter((call) => call[1] === "select");
    expect(selects.length).toBeGreaterThan(0);
    for (const select of selects) {
      expect(select[2]).not.toBe("*");
      expect(select[2]).not.toMatch(/visib|eff_/);
    }
    expect(calledWith("maps", "eq", "world_id", WORLD)).toBe(true);
  });

  test("devuelve el mapa con sus capas ordenadas y la opacidad como número", async () => {
    mocks.rows.map_layers = [
      { id: LAYER_A, name: "Rutas", asset_id: ID(41), opacity: 0.5, position: "a0" },
      { id: LAYER_B, name: "Nombres", asset_id: ID(42), opacity: "1", position: "a1" },
    ];
    const data = await getMapData("mundo", MAP);
    expect(data).toMatchObject({
      id: MAP,
      worldId: WORLD,
      name: "Valdoria",
      width: 2000,
      height: 1000,
      baseAssetId: ID(40),
      page: null,
      expansionId: null,
    });
    expect(data?.layers).toEqual([
      { id: LAYER_A, name: "Rutas", assetId: ID(41), opacity: 0.5, position: "a0" },
      { id: LAYER_B, name: "Nombres", assetId: ID(42), opacity: 1, position: "a1" },
    ]);
    expect(calledWith("map_layers", "order", "position")).toBe(true);
  });

  test("pines sin destino y con destino visible", async () => {
    mocks.rows.map_pins = [
      pin(1),
      pin(2, { target_page_id: PAGE_OK, icon: "page" }),
      pin(3, { target_map_id: MAP_OK }),
    ];
    mocks.rows.pages = [{ id: PAGE_OK, title: "Aldea", icon: "🏰" }];
    mocks.rows.maps = [{ id: MAP_OK, name: "Mazmorra" }];
    const data = await getMapData("mundo", MAP);
    expect(data?.pins.map((one) => one.target)).toEqual([
      { kind: "none" },
      { kind: "page", pageId: PAGE_OK, pageIcon: "🏰" },
      { kind: "map", mapId: MAP_OK, mapName: "Mazmorra" },
    ]);
  });

  test("el ícono de la página solo pasa si es un emoji o uno conocido de la galería", async () => {
    mocks.rows.map_pins = [
      pin(1, { target_page_id: PAGE_OK }),
      pin(2, { target_page_id: ID(22) }),
      pin(3, { target_page_id: ID(23) }),
      pin(4, { target_page_id: ID(24) }),
      pin(5, { target_page_id: ID(25) }),
    ];
    mocks.rows.pages = [
      { id: PAGE_OK, title: "A", icon: `asset:${ID(50)}` },
      { id: ID(22), title: "B", icon: "" },
      { id: ID(23), title: "C", icon: "⚔️" },
      { id: ID(24), title: "D", icon: "icon:faro" },
      { id: ID(25), title: "E", icon: "icon:nada" },
    ];
    const data = await getMapData("mundo", MAP);
    expect(
      data?.pins.map((one) => (one.target.kind === "page" ? one.target.pageIcon : "otro")),
    ).toEqual([null, null, "⚔️", "icon:faro", null]);
  });

  test("un pin hacia una página que la consulta no devuelve sale «???» y no filtra título ni id", async () => {
    mocks.rows.map_pins = [pin(1, { target_page_id: PAGE_SECRET, label: SECRET_TITLE })];
    // La página oculta, en la papelera o de otro mundo no está entre las filas
    mocks.rows.pages = [];
    const data = await getMapData("mundo", MAP);
    expect(data?.pins[0]).toMatchObject({ label: "???", target: { kind: "hidden" } });
    const json = JSON.stringify(data);
    expect(json).not.toContain(PAGE_SECRET);
    expect(json).not.toContain(SECRET_TITLE);
  });

  test("la consulta de páginas y de mapas destino se limita al mundo del mapa", async () => {
    mocks.rows.map_pins = [pin(1, { target_page_id: PAGE_OK }), pin(2, { target_map_id: MAP_OK })];
    await getMapData("mundo", MAP);
    expect(calledWith("pages", "eq", "world_id", WORLD)).toBe(true);
    expect(calledWith("pages", "in", "id", PAGE_OK)).toBe(true);
    expect(mocks.calls.filter((call) => call[0] === "maps" && call[1] === "in")).toEqual([
      ["maps", "in", "id", MAP_OK],
    ]);
    expect(
      mocks.calls.filter(
        (call) => call[0] === "maps" && call[1] === "eq" && call[2] === "world_id",
      ),
    ).toHaveLength(2);
  });

  test("un pin hacia un mapa que no es visible sale «???» y no filtra nombre ni id", async () => {
    mocks.rows.map_pins = [pin(1, { target_map_id: MAP_SECRET, label: SECRET_MAP_NAME })];
    mocks.rows.maps = [];
    const data = await getMapData("mundo", MAP);
    expect(data?.pins[0]).toMatchObject({
      label: "???",
      icon: "pin",
      color: "gray",
      target: { kind: "hidden" },
    });
    const json = JSON.stringify(data);
    expect(json).not.toContain(MAP_SECRET);
    expect(json).not.toContain(SECRET_MAP_NAME);
  });

  test("la página asociada solo sale si es visible, con su título", async () => {
    mocks.single.maps = { ...mapRow, page_id: PAGE_OK };
    mocks.rows.pages = [{ id: PAGE_OK, title: "Aldea", icon: null }];
    expect((await getMapData("mundo", MAP))?.page).toEqual({ id: PAGE_OK, title: "Aldea" });

    mocks.rows.pages = [];
    const hidden = await getMapData("mundo", MAP);
    expect(hidden?.page).toBeNull();
    expect(JSON.stringify(hidden)).not.toContain(PAGE_OK);
  });

  test("un pin de una capa que el lector no ve se descarta (defensa en profundidad)", async () => {
    mocks.rows.map_layers = [
      { id: LAYER_A, name: "Visible", asset_id: ID(41), opacity: 1, position: "a0" },
    ];
    mocks.rows.map_pins = [
      pin(1, { layer_id: LAYER_A }),
      pin(2, { layer_id: LAYER_B, label: "CANARIO-pin" }),
      pin(3),
    ];
    const data = await getMapData("mundo", MAP);
    expect(data?.pins.map((one) => one.id)).toEqual([ID(101), ID(103)]);
    expect(JSON.stringify(data)).not.toContain("CANARIO-pin");
    expect(JSON.stringify(data)).not.toContain(LAYER_B);
  });

  test("las capas ocultas no vienen y sus pines tampoco, aunque la base los devolviera", async () => {
    // La base solo devolvió la capa visible; el pin de la capa oculta (B) y el de una capa
    // desconocida no pueden salir, y la clave de orden de la visible llega tal cual
    mocks.rows.map_layers = [
      { id: LAYER_A, name: "Visible", asset_id: ID(41), opacity: 1, position: "a0V" },
    ];
    mocks.rows.map_pins = [
      pin(1, { layer_id: LAYER_A }),
      pin(2, { layer_id: LAYER_B, label: "CANARIO-capa-oculta" }),
      pin(3, { layer_id: ID(12), label: "CANARIO-capa-ajena" }),
    ];
    const data = await getMapData("mundo", MAP);
    expect(data?.layers.map((layer) => layer.id)).toEqual([LAYER_A]);
    expect(data?.layers[0]?.position).toBe("a0V");
    expect(data?.pins.map((one) => one.id)).toEqual([ID(101)]);
    expect(JSON.stringify(data)).not.toContain("CANARIO");
  });

  test("un ícono o color desconocido cae a los de por defecto", async () => {
    mocks.rows.map_pins = [pin(1, { icon: "dragon", color: "fucsia" })];
    const data = await getMapData("mundo", MAP);
    expect(data?.pins[0]).toMatchObject({ icon: "pin", color: "gold" });
  });
});

describe("getMapList", () => {
  test("lista los mapas del mundo con el nombre de su expansión", async () => {
    mocks.rows.maps = [
      { id: MAP, name: "Valdoria", base_asset_id: ID(40), expansion_id: null },
      { id: MAP_OK, name: "Ruinas", base_asset_id: ID(43), expansion_id: ID(60) },
    ];
    mocks.rows.expansions = [{ id: ID(60), name: "Tierras Rotas" }];
    expect(await getMapList(WORLD)).toEqual([
      { id: MAP, name: "Valdoria", baseAssetId: ID(40), expansionName: null },
      { id: MAP_OK, name: "Ruinas", baseAssetId: ID(43), expansionName: "Tierras Rotas" },
    ]);
    expect(calledWith("maps", "eq", "world_id", WORLD)).toBe(true);
    expect(calledWith("expansions", "in", "id", ID(60))).toBe(true);
  });

  test("sin mapas no consulta expansiones; un mundo que no es uuid da lista vacía", async () => {
    expect(await getMapList(WORLD)).toEqual([]);
    expect(mocks.calls.some((call) => call[0] === "expansions")).toBe(false);
    mocks.calls = [];
    expect(await getMapList("raro")).toEqual([]);
    expect(mocks.calls).toEqual([]);
  });
});

describe("getMapGmInfo", () => {
  test("llama al RPC y devuelve la visibilidad de mapa, capas y pines", async () => {
    mocks.rpc = {
      error: null,
      data: {
        map: { visibility: "custom", visibleTo: [ID(70)], expansionId: ID(60) },
        layers: { [LAYER_A]: { visibility: "all", visibleTo: [] } },
        pins: { [ID(101)]: { visibility: "gm", visibleTo: [] } },
      },
    };
    expect(await getMapGmInfo(MAP)).toEqual({
      map: { visibility: "custom", visibleTo: [ID(70)], expansionId: ID(60) },
      layers: { [LAYER_A]: { visibility: "all", visibleTo: [] } },
      pins: { [ID(101)]: { visibility: "gm", visibleTo: [] } },
    });
    expect(mocks.calls).toContainEqual(["rpc", "map_visibility_info", `{"p_map_id":"${MAP}"}`]);
  });

  test("si el RPC falla (no es GM) es null", async () => {
    mocks.rpc = { data: null, error: { code: "42501" } };
    expect(await getMapGmInfo(MAP)).toBeNull();
  });

  test("una respuesta sin forma de información es null, y una visibilidad rara cae a «gm»", async () => {
    mocks.rpc = { data: "basura", error: null };
    expect(await getMapGmInfo(MAP)).toBeNull();
    mocks.rpc = {
      error: null,
      data: { map: { visibility: "private", visibleTo: "x" }, layers: {}, pins: {} },
    };
    expect(await getMapGmInfo(MAP)).toEqual({
      map: { visibility: "gm", visibleTo: [], expansionId: null },
      layers: {},
      pins: {},
    });
  });

  test("un id que no es uuid es null sin llamar al RPC", async () => {
    expect(await getMapGmInfo("x")).toBeNull();
    expect(mocks.calls).toEqual([]);
  });
});

describe("getMapEditedFlags", () => {
  const layers = [
    { id: LAYER_A, assetId: ID(41) },
    { id: LAYER_B, assetId: ID(42) },
  ];
  const sizes = {
    [LAYER_A]: { width: 1200, height: 800 },
    [LAYER_B]: { width: 5000, height: 3000 },
  };

  test("baseEdited y edited salen true solo si hay fila de image_edits para esa imagen", async () => {
    mocks.rows.image_edits = [
      { asset_id: ID(40), source_asset_id: ID(50) },
      { asset_id: ID(42), source_asset_id: ID(51) },
    ];
    mocks.rows.assets = [
      { id: ID(41), width: 1200, height: 800 },
      { id: ID(42), width: 5000, height: 3000 },
    ];
    expect(await getMapEditedFlags({ baseAssetId: ID(40), layers })).toEqual({
      baseEdited: true,
      layers: { [LAYER_A]: false, [LAYER_B]: true },
      layerSizes: sizes,
    });
    // Se pregunta por la base y por las capas, con las columnas justas
    expect(calledWith("image_edits", "select", "asset_id, source_asset_id")).toBe(true);
    expect(calledWith("image_edits", "in", "asset_id", [ID(40), ID(41), ID(42)].join(","))).toBe(
      true,
    );
    expect(calledWith("assets", "select", "id, width, height")).toBe(true);
  });

  test("para un jugador (RLS: 0 filas) todo sale false y sin medidas", async () => {
    mocks.rows.image_edits = [];
    expect(await getMapEditedFlags({ baseAssetId: ID(40), layers })).toEqual({
      baseEdited: false,
      layers: { [LAYER_A]: false, [LAYER_B]: false },
      layerSizes: {
        [LAYER_A]: { width: null, height: null },
        [LAYER_B]: { width: null, height: null },
      },
    });
  });

  test("una fila de otra imagen no marca nada", async () => {
    mocks.rows.image_edits = [{ asset_id: ID(99), source_asset_id: ID(50) }];
    const flags = await getMapEditedFlags({ baseAssetId: ID(40), layers });
    expect(flags.baseEdited).toBe(false);
    expect(flags.layers).toEqual({ [LAYER_A]: false, [LAYER_B]: false });
  });

  test("un mapa sin capas no consulta las medidas", async () => {
    await getMapEditedFlags({ baseAssetId: ID(40), layers: [] });
    expect(mocks.calls.some((call) => call[0] === "assets")).toBe(false);
  });
});
