import { beforeEach, describe, expect, test, vi } from "vitest";
import { getPlayContext, getPlaythroughRoster, getPlayState } from "./dungeon-play";
import type { WorldContext } from "./worlds";

type Call = { table: string; select?: string; filters: string[][]; order: string[] };

const mocks = vi.hoisted(() => ({
  calls: [] as { table: string; select?: string; filters: string[][]; order: string[] }[],
  /** Filas que devuelve cada tabla (RLS ya aplicada). */
  rows: {} as Record<string, unknown[]>,
  errors: {} as Record<string, { code?: string }>,
  viewAs: null as { id: string; label: string } | null,
}));

function chain(table: string) {
  const call: Call = { table, filters: [], order: [] };
  mocks.calls.push(call);
  const proxy: Record<string, unknown> = {};
  proxy.select = (columns: string) => {
    call.select = columns;
    return proxy;
  };
  proxy.eq = (column: string, value: unknown) => {
    call.filters.push([column, String(value)]);
    return proxy;
  };
  proxy.order = (column: string) => {
    call.order.push(column);
    return proxy;
  };
  const result = () => {
    const error = mocks.errors[table] ?? null;
    return error ? { data: null, error } : { data: mocks.rows[table] ?? [], error: null };
  };
  proxy.maybeSingle = () => {
    const { data, error } = result();
    return Promise.resolve({ data: (data as unknown[] | null)?.[0] ?? null, error });
  };
  proxy.then = (resolve: (value: unknown) => void) => resolve(result());
  return proxy;
}

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ from: chain }),
}));
vi.mock("@/server/queries/view-as", () => ({ getViewAs: async () => mocks.viewAs }));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WORLD = ID(1);
const DUNGEON = ID(2);
const PLAYTHROUGH = ID(3);

const world = (overrides: Partial<WorldContext>) =>
  ({
    id: WORLD,
    myRole: "gm",
    currentPlaythrough: { id: PLAYTHROUGH, name: "Los Lobos" },
    ...overrides,
  }) as WorldContext;

beforeEach(() => {
  mocks.calls = [];
  mocks.rows = {};
  mocks.errors = {};
  mocks.viewAs = null;
});

describe("getPlayContext", () => {
  test("el GM con partida en curso la recibe con su nombre", async () => {
    expect(await getPlayContext(world({}))).toEqual({
      reason: null,
      playthroughId: PLAYTHROUGH,
      playthroughName: "Los Lobos",
    });
  });

  test("el GM sin partida en curso: no-playthrough", async () => {
    expect(await getPlayContext(world({ currentPlaythrough: null }))).toEqual({
      reason: "no-playthrough",
    });
  });

  test("el GM en «Ver como…»: view-as, aunque tenga partida en curso", async () => {
    mocks.viewAs = { id: ID(9), label: "Lyra · Los Lobos (Ana)" };
    expect(await getPlayContext(world({}))).toEqual({ reason: "view-as" });
  });

  test("un jugador nunca recibe una partida para dirigir", async () => {
    expect(await getPlayContext(world({ myRole: "player" }))).toEqual({
      reason: "no-playthrough",
    });
  });
});

describe("getPlayState", () => {
  test("indexa los estados por id y trae el grupo", async () => {
    mocks.rows = {
      dungeon_room_states: [
        { room_id: ID(10), revealed: true, visited: false },
        { room_id: ID(11), revealed: false, visited: true },
      ],
      dungeon_door_states: [
        { door_id: ID(20), state: "open" },
        { door_id: ID(21), state: "revealed" },
      ],
      dungeon_pin_states: [{ pin_id: ID(30), resolved: true }],
      dungeon_parties: [{ room_id: ID(10) }],
    };
    expect(await getPlayState(WORLD, DUNGEON, PLAYTHROUGH)).toEqual({
      rooms: {
        [ID(10)]: { revealed: true, visited: false },
        [ID(11)]: { revealed: false, visited: true },
      },
      doors: { [ID(20)]: "open", [ID(21)]: "revealed" },
      pins: { [ID(30)]: { resolved: true } },
      party: { roomId: ID(10) },
      fog: {},
      tokens: {},
    });
  });

  test("sin filas: estados vacíos y sin grupo", async () => {
    expect(await getPlayState(WORLD, DUNGEON, PLAYTHROUGH)).toEqual({
      rooms: {},
      doors: {},
      pins: {},
      party: null,
      fog: {},
      tokens: {},
    });
  });

  test("un grupo sin sala marcada es una fila con roomId null", async () => {
    mocks.rows = { dungeon_parties: [{ room_id: null }] };
    expect((await getPlayState(WORLD, DUNGEON, PLAYTHROUGH)).party).toEqual({ roomId: null });
  });

  test("lee solo esa partida y ese mundo, y solo las filas de esa mazmorra", async () => {
    await getPlayState(WORLD, DUNGEON, PLAYTHROUGH);
    const byTable = (table: string) => mocks.calls.find((call) => call.table === table);
    for (const table of ["dungeon_room_states", "dungeon_door_states", "dungeon_pin_states"]) {
      const call = byTable(table);
      expect(call?.filters).toContainEqual(["playthrough_id", PLAYTHROUGH]);
      expect(call?.filters).toContainEqual(["world_id", WORLD]);
      // el filtro por mazmorra pasa por la sala / puerta / pin (que cuelgan de un piso)
      expect(
        call?.filters.some(
          ([column, value]) => column?.endsWith("dungeon_id") && value === DUNGEON,
        ),
      ).toBe(true);
    }
    expect(byTable("dungeon_parties")?.filters).toEqual(
      expect.arrayContaining([
        ["playthrough_id", PLAYTHROUGH],
        ["dungeon_id", DUNGEON],
        ["world_id", WORLD],
      ]),
    );
  });

  test("trae la niebla pintada por piso y las fichas por id", async () => {
    mocks.rows = {
      dungeon_fog: [
        { floor_id: ID(40), cols: 2, rows: 2, cells: "0120" },
        { floor_id: ID(41), cols: 3, rows: 1, cells: "222" },
      ],
      dungeon_tokens: [
        { id: ID(50), participation_id: ID(60), label: "Lyra", floor_id: ID(40), col: 1, row: 0 },
        { id: ID(51), participation_id: null, label: "Goblin", floor_id: ID(41), col: 2, row: 0 },
      ],
    };
    const state = await getPlayState(WORLD, DUNGEON, PLAYTHROUGH);
    expect(state.fog).toEqual({
      [ID(40)]: { cols: 2, rows: 2, cells: "0120" },
      [ID(41)]: { cols: 3, rows: 1, cells: "222" },
    });
    expect(state.tokens).toEqual({
      [ID(50)]: {
        id: ID(50),
        participationId: ID(60),
        label: "Lyra",
        floorId: ID(40),
        col: 1,
        row: 0,
      },
      [ID(51)]: {
        id: ID(51),
        participationId: null,
        label: "Goblin",
        floorId: ID(41),
        col: 2,
        row: 0,
      },
    });
    expect(state.failed).toBeUndefined();
  });

  test("ignora una niebla cuyo texto no cuadra con su tamaño", async () => {
    mocks.rows = {
      dungeon_fog: [
        { floor_id: ID(40), cols: 2, rows: 2, cells: "012" },
        { floor_id: ID(41), cols: 2, rows: 1, cells: "0x" },
        { floor_id: ID(42), cols: 2, rows: 1, cells: "12" },
      ],
    };
    expect((await getPlayState(WORLD, DUNGEON, PLAYTHROUGH)).fog).toEqual({
      [ID(42)]: { cols: 2, rows: 1, cells: "12" },
    });
  });

  test("lee la niebla y las fichas solo de esa partida, ese mundo y esa mazmorra", async () => {
    await getPlayState(WORLD, DUNGEON, PLAYTHROUGH);
    for (const table of ["dungeon_fog", "dungeon_tokens"]) {
      const call = mocks.calls.find((one) => one.table === table);
      expect(call?.filters).toEqual(
        expect.arrayContaining([
          ["playthrough_id", PLAYTHROUGH],
          ["world_id", WORLD],
          ["dungeon_id", DUNGEON],
        ]),
      );
    }
  });

  test.each(["dungeon_fog", "dungeon_tokens"])(
    "un error leyendo %s devuelve vacío con failed: true",
    async (table) => {
      mocks.rows = { dungeon_room_states: [{ room_id: ID(10), revealed: true, visited: true }] };
      mocks.errors = { [table]: { code: "XX000" } };
      expect(await getPlayState(WORLD, DUNGEON, PLAYTHROUGH)).toEqual({
        rooms: {},
        doors: {},
        pins: {},
        party: null,
        fog: {},
        tokens: {},
        failed: true,
      });
    },
  );

  test("ante un error de lectura devuelve vacío con failed: true", async () => {
    mocks.rows = { dungeon_room_states: [{ room_id: ID(10), revealed: true, visited: true }] };
    mocks.errors = { dungeon_door_states: { code: "XX000" } };
    expect(await getPlayState(WORLD, DUNGEON, PLAYTHROUGH)).toEqual({
      rooms: {},
      doors: {},
      pins: {},
      party: null,
      fog: {},
      tokens: {},
      failed: true,
    });
  });

  test("ids que no son UUID: vacío sin tocar la base", async () => {
    expect(await getPlayState("x", DUNGEON, PLAYTHROUGH)).toEqual({
      rooms: {},
      doors: {},
      pins: {},
      party: null,
      fog: {},
      tokens: {},
    });
    expect(await getPlayState(WORLD, "x", PLAYTHROUGH)).toMatchObject({ rooms: {} });
    expect(await getPlayState(WORLD, DUNGEON, "x")).toMatchObject({ rooms: {} });
    expect(mocks.calls).toEqual([]);
  });
});

describe("getPlaythroughRoster", () => {
  test("lista las participaciones activas con el nombre del personaje, en orden de llegada", async () => {
    mocks.rows = {
      participations: [
        { id: ID(60), characters: { name: "Lyra" } },
        { id: ID(61), characters: { name: "Brann" } },
      ],
    };
    expect(await getPlaythroughRoster(WORLD, PLAYTHROUGH)).toEqual({
      entries: [
        { participationId: ID(60), name: "Lyra" },
        { participationId: ID(61), name: "Brann" },
      ],
      failed: false,
    });
    const call = mocks.calls.find((one) => one.table === "participations");
    expect(call?.filters).toEqual([
      ["playthrough_id", PLAYTHROUGH],
      ["world_id", WORLD],
      ["status", "active"],
    ]);
    expect(call?.order).toEqual(["joined_at", "id"]);
  });

  test("salta las participaciones sin personaje legible", async () => {
    mocks.rows = {
      participations: [
        { id: ID(60), characters: null },
        { id: ID(61), characters: { name: "" } },
        { id: ID(63), characters: { name: "   " } },
        { id: ID(62), characters: { name: "  Brann " } },
      ],
    };
    expect(await getPlaythroughRoster(WORLD, PLAYTHROUGH)).toEqual({
      entries: [{ participationId: ID(62), name: "Brann" }],
      failed: false,
    });
  });

  test("un error de lectura se distingue de «no hay jugadores»", async () => {
    mocks.errors = { participations: { code: "XX000" } };
    expect(await getPlaythroughRoster(WORLD, PLAYTHROUGH)).toEqual({ entries: [], failed: true });
    mocks.errors = {};
    mocks.rows = { participations: [] };
    expect(await getPlaythroughRoster(WORLD, PLAYTHROUGH)).toEqual({ entries: [], failed: false });
  });

  test("ids que no son UUID: falla sin tocar la base", async () => {
    expect(await getPlaythroughRoster("x", PLAYTHROUGH)).toEqual({ entries: [], failed: true });
    expect(await getPlaythroughRoster(WORLD, "x")).toEqual({ entries: [], failed: true });
    expect(mocks.calls).toEqual([]);
  });
});
