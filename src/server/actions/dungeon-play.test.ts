import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { esDungeons } from "@/i18n/dungeons";
import {
  restorePlay,
  setDoorState,
  setFloorReveal,
  setParty,
  setPinResolved,
  setRoomState,
} from "./dungeon-play";

type Call = {
  table: string;
  op: string;
  payload?: unknown;
  filters: string[][];
  options?: unknown;
};

const mocks = vi.hoisted(() => ({
  calls: [] as {
    table: string;
    op: string;
    payload?: unknown;
    filters: string[][];
    options?: unknown;
  }[],
  /** Filas que devuelve un SELECT, por tabla. */
  rows: {} as Record<string, unknown[]>,
  /** Filas que devuelve una escritura con `.select(...)` (vacío: no cambió ninguna). */
  written: [{ id: "fila" }] as unknown[],
  /** Error de la base por operación: "tabla.op" (p. ej. "dungeon_room_states.upsert"). */
  errors: {} as Record<string, { code?: string; message?: string }>,
  rpc: vi.fn(),
  refresh: vi.fn(),
  revalidatePath: vi.fn(),
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
}));

function chain(table: string) {
  const call: Call = { table, op: "select", filters: [] };
  mocks.calls.push(call);
  const proxy: Record<string, unknown> = {};
  for (const op of ["insert", "update", "delete", "upsert"]) {
    proxy[op] = (payload?: unknown, options?: unknown) => {
      call.op = op;
      call.payload = payload;
      call.options = options;
      return proxy;
    };
  }
  for (const method of ["select", "order", "limit"]) proxy[method] = () => proxy;
  for (const method of ["eq", "in"]) {
    proxy[method] = (column: string, value: unknown) => {
      call.filters.push([column, String(value)]);
      return proxy;
    };
  }
  const result = () => {
    const error = mocks.errors[`${table}.${call.op}`] ?? null;
    if (error) return { data: null, error };
    if (call.op !== "select") return { data: mocks.written, error: null };
    return { data: mocks.rows[table] ?? [], error: null };
  };
  proxy.maybeSingle = () => {
    const { data, error } = result();
    return Promise.resolve({ data: (data as unknown[] | null)?.[0] ?? null, error });
  };
  proxy.then = (resolve: (value: unknown) => void) => resolve(result());
  return proxy;
}

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath, refresh: mocks.refresh }));
vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ from: chain, rpc: mocks.rpc }),
}));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const worldSlug = "eldoria";
const WORLD = ID(1);
const dungeonId = ID(2);
const floorId = ID(3);
const roomId = ID(4);
const doorId = ID(5);
const pinId = ID(6);
const PLAYTHROUGH = ID(7);

const gmWorld = {
  id: WORLD,
  myRole: "gm",
  currentPlaythrough: { id: PLAYTHROUGH, name: "Los Lobos" },
};

const errors = esDungeons.errors;
const noPlaythrough = esDungeons.play.errors.noPlaythrough;

/** Cada acción con una entrada válida: para probar lo común a todas. */
const actions: [string, () => Promise<{ ok: boolean; error?: string }>][] = [
  ["setRoomState", () => setRoomState({ worldSlug, roomId, revealed: true })],
  ["setDoorState", () => setDoorState({ worldSlug, doorId, state: "open" })],
  ["setPinResolved", () => setPinResolved({ worldSlug, pinId, resolved: true })],
  ["setParty", () => setParty({ worldSlug, dungeonId, roomId, revealOnEnter: true })],
  ["setFloorReveal", () => setFloorReveal({ worldSlug, floorId, mode: "all" })],
];

beforeEach(() => {
  mocks.calls = [];
  mocks.rows = {
    dungeon_floors: [{ id: floorId }],
    dungeon_rooms: [{ id: ID(10) }, { id: ID(11) }],
    dungeon_doors: [{ id: ID(20) }, { id: ID(21) }, { id: ID(22) }],
  };
  mocks.written = [{ id: "fila" }];
  mocks.errors = {};
  mocks.rpc.mockReset();
  mocks.rpc.mockResolvedValue({ data: null, error: null });
  mocks.refresh.mockClear();
  mocks.revalidatePath.mockClear();
  mocks.getViewAs.mockReset();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockReset();
  mocks.getWorldContext.mockResolvedValue(gmWorld);
});

/** Las escrituras en orden. */
const writes = () => mocks.calls.filter((c) => c.op !== "select");
const first = () => {
  const call = writes()[0];
  if (!call) throw new Error("no hubo escrituras");
  return call;
};

describe("permisos (comunes a todas las acciones)", () => {
  test.each(actions)("%s: un jugador recibe onlyGm sin tocar la base", async (_n, run) => {
    mocks.getWorldContext.mockResolvedValue({ ...gmWorld, myRole: "player" });
    expect(await run()).toEqual({ ok: false, error: errors.onlyGm });
    expect(mocks.calls).toEqual([]);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test.each(actions)("%s: sin mundo recibe onlyGm", async (_n, run) => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect(await run()).toEqual({ ok: false, error: errors.onlyGm });
    expect(mocks.calls).toEqual([]);
  });

  test.each(actions)(
    "%s: el GM en «Ver como…» recibe viewAs sin tocar la base",
    async (_n, run) => {
      mocks.getViewAs.mockResolvedValue({ id: ID(9), label: "Ana" });
      expect(await run()).toEqual({ ok: false, error: es.dice.errors.viewAs });
      expect(mocks.calls).toEqual([]);
      expect(mocks.rpc).not.toHaveBeenCalled();
    },
  );

  test.each(actions)(
    "%s: sin partida en curso recibe noPlaythrough sin escribir",
    async (_n, run) => {
      mocks.getWorldContext.mockResolvedValue({ ...gmWorld, currentPlaythrough: null });
      expect(await run()).toEqual({ ok: false, error: noPlaythrough });
      expect(mocks.calls).toEqual([]);
      expect(mocks.rpc).not.toHaveBeenCalled();
      expect(mocks.refresh).not.toHaveBeenCalled();
    },
  );

  test.each(actions)("%s: el GM con partida en curso termina bien y refresca", async (_n, run) => {
    expect(await run()).toEqual({ ok: true });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      "/w/[worldSlug]/mazmorras/[dungeonId]",
      "page",
    );
  });
});

describe("entradas inválidas", () => {
  test.each([
    [
      "setRoomState con un id que no es UUID",
      () => setRoomState({ worldSlug, roomId: "x", revealed: true }),
    ],
    ["setRoomState sin revealed ni visited", () => setRoomState({ worldSlug, roomId })],
    [
      "setRoomState con revealed que no es booleano",
      () => setRoomState({ worldSlug, roomId, revealed: "si" as never }),
    ],
    ["setRoomState sin worldSlug", () => setRoomState({ worldSlug: "", roomId, revealed: true })],
    [
      "setDoorState con un estado desconocido",
      () => setDoorState({ worldSlug, doorId, state: "closed" as never }),
    ],
    [
      "setDoorState con un id que no es UUID",
      () => setDoorState({ worldSlug, doorId: "x", state: "open" }),
    ],
    [
      "setPinResolved con resolved que no es booleano",
      () => setPinResolved({ worldSlug, pinId, resolved: 1 as never }),
    ],
    [
      "setPinResolved con un id que no es UUID",
      () => setPinResolved({ worldSlug, pinId: "x", resolved: true }),
    ],
    [
      "setParty con una sala que no es UUID",
      () => setParty({ worldSlug, dungeonId, roomId: "x", revealOnEnter: false }),
    ],
    [
      "setParty con una mazmorra que no es UUID",
      () => setParty({ worldSlug, dungeonId: "x", roomId, revealOnEnter: false }),
    ],
    [
      "setFloorReveal con un modo desconocido",
      () => setFloorReveal({ worldSlug, floorId, mode: "some" as never }),
    ],
    [
      "setFloorReveal con un piso que no es UUID",
      () => setFloorReveal({ worldSlug, floorId: "x", mode: "all" }),
    ],
  ])("%s no llama a la base", async (_n, run) => {
    expect(await run()).toEqual({ ok: false, error: errors.invalid });
    expect(mocks.calls).toEqual([]);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.getWorldContext).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("setRoomState", () => {
  test("revela una sala: upsert con el mundo y la partida que decide el servidor", async () => {
    expect(await setRoomState({ worldSlug, roomId, revealed: true })).toEqual({ ok: true });
    expect(first()).toMatchObject({
      table: "dungeon_room_states",
      op: "upsert",
      payload: { playthrough_id: PLAYTHROUGH, room_id: roomId, world_id: WORLD, revealed: true },
      options: { onConflict: "playthrough_id,room_id" },
    });
    // solo manda lo que se pidió: no pisa «visitada»
    expect(first().payload).not.toHaveProperty("visited");
  });

  test("marca visitada sin tocar «revelada»", async () => {
    await setRoomState({ worldSlug, roomId, visited: true });
    expect(first().payload).toEqual({
      playthrough_id: PLAYTHROUGH,
      room_id: roomId,
      world_id: WORLD,
      visited: true,
    });
  });

  test("puede mandar las dos a la vez", async () => {
    await setRoomState({ worldSlug, roomId, revealed: false, visited: true });
    expect(first().payload).toMatchObject({ revealed: false, visited: true });
  });

  test("la partida sale del servidor aunque el cliente mande otra", async () => {
    await setRoomState({ worldSlug, roomId, revealed: true, playthroughId: ID(99) } as never);
    expect(first().payload).toMatchObject({ playthrough_id: PLAYTHROUGH, world_id: WORLD });
    expect(JSON.stringify(first().payload)).not.toContain(ID(99));
  });

  test("alternar varias veces seguidas funciona (cada una es un upsert)", async () => {
    expect(await setRoomState({ worldSlug, roomId, revealed: true })).toEqual({ ok: true });
    expect(await setRoomState({ worldSlug, roomId, revealed: false })).toEqual({ ok: true });
    expect(await setRoomState({ worldSlug, roomId, revealed: true })).toEqual({ ok: true });
    expect(writes().map((call) => (call.payload as { revealed: boolean }).revealed)).toEqual([
      true,
      false,
      true,
    ]);
    expect(mocks.refresh).toHaveBeenCalledTimes(3);
  });

  test("una sala de otro mundo (23503) falla sin refrescar", async () => {
    mocks.errors["dungeon_room_states.upsert"] = { code: "23503" };
    expect(await setRoomState({ worldSlug, roomId, revealed: true })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("23514 es invalid; 42501 y desconocidos son failed", async () => {
    mocks.errors["dungeon_room_states.upsert"] = { code: "23514" };
    expect(await setRoomState({ worldSlug, roomId, revealed: true })).toEqual({
      ok: false,
      error: errors.invalid,
    });
    mocks.errors["dungeon_room_states.upsert"] = { code: "42501" };
    expect(await setRoomState({ worldSlug, roomId, revealed: true })).toEqual({
      ok: false,
      error: errors.failed,
    });
    mocks.errors["dungeon_room_states.upsert"] = { code: "XX000" };
    expect(await setRoomState({ worldSlug, roomId, revealed: true })).toEqual({
      ok: false,
      error: errors.failed,
    });
  });

  test("sin filas devueltas (la base no escribió nada) es failed", async () => {
    mocks.written = [];
    expect(await setRoomState({ worldSlug, roomId, revealed: true })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("setDoorState", () => {
  test.each(["revealed", "open"] as const)(
    "«%s» hace upsert del estado de la puerta",
    async (state) => {
      expect(await setDoorState({ worldSlug, doorId, state })).toEqual({ ok: true });
      expect(first()).toMatchObject({
        table: "dungeon_door_states",
        op: "upsert",
        payload: { playthrough_id: PLAYTHROUGH, door_id: doorId, world_id: WORLD, state },
        options: { onConflict: "playthrough_id,door_id" },
      });
    },
  );

  test("«hidden» borra la fila de esa partida y esa puerta", async () => {
    expect(await setDoorState({ worldSlug, doorId, state: "hidden" })).toEqual({ ok: true });
    expect(first()).toMatchObject({ table: "dungeon_door_states", op: "delete" });
    expect(first().filters).toEqual([
      ["playthrough_id", PLAYTHROUGH],
      ["door_id", doorId],
      ["world_id", WORLD],
    ]);
  });

  test("«hidden» sobre una puerta que ya estaba oculta (sin fila) sale bien", async () => {
    mocks.written = [];
    expect(await setDoorState({ worldSlug, doorId, state: "hidden" })).toEqual({ ok: true });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  test("una puerta de otro mundo (23503) falla sin refrescar", async () => {
    mocks.errors["dungeon_door_states.upsert"] = { code: "23503" };
    expect(await setDoorState({ worldSlug, doorId, state: "open" })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("un estado inválido en la base (23514) es invalid", async () => {
    mocks.errors["dungeon_door_states.upsert"] = { code: "23514" };
    expect(await setDoorState({ worldSlug, doorId, state: "open" })).toEqual({
      ok: false,
      error: errors.invalid,
    });
  });

  test("un error al borrar se traduce", async () => {
    mocks.errors["dungeon_door_states.delete"] = { code: "42501" };
    expect(await setDoorState({ worldSlug, doorId, state: "hidden" })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("sin filas devueltas por el upsert es failed", async () => {
    mocks.written = [];
    expect(await setDoorState({ worldSlug, doorId, state: "open" })).toEqual({
      ok: false,
      error: errors.failed,
    });
  });
});

describe("setPinResolved", () => {
  test.each([true, false])("resolved=%s hace upsert del estado del pin", async (resolved) => {
    expect(await setPinResolved({ worldSlug, pinId, resolved })).toEqual({ ok: true });
    expect(first()).toMatchObject({
      table: "dungeon_pin_states",
      op: "upsert",
      payload: { playthrough_id: PLAYTHROUGH, pin_id: pinId, world_id: WORLD, resolved },
      options: { onConflict: "playthrough_id,pin_id" },
    });
  });

  test("un pin de otro mundo (23503) falla sin refrescar", async () => {
    mocks.errors["dungeon_pin_states.upsert"] = { code: "23503" };
    expect(await setPinResolved({ worldSlug, pinId, resolved: true })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("sin filas devueltas es failed", async () => {
    mocks.written = [];
    expect(await setPinResolved({ worldSlug, pinId, resolved: true })).toEqual({
      ok: false,
      error: errors.failed,
    });
  });
});

describe("setParty", () => {
  test("llama a dungeon_move_party con la partida del servidor y revelando", async () => {
    expect(await setParty({ worldSlug, dungeonId, roomId, revealOnEnter: true })).toEqual({
      ok: true,
    });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith("dungeon_move_party", {
      p_playthrough_id: PLAYTHROUGH,
      p_dungeon_id: dungeonId,
      p_room_id: roomId,
      p_reveal: true,
    });
    expect(mocks.calls).toEqual([]);
  });

  test("sin revealOnEnter no revela", async () => {
    await setParty({ worldSlug, dungeonId, roomId, revealOnEnter: false });
    expect(mocks.rpc).toHaveBeenCalledWith(
      "dungeon_move_party",
      expect.objectContaining({ p_reveal: false }),
    );
  });

  test("revealOnEnter por defecto es falso", async () => {
    await setParty({ worldSlug, dungeonId, roomId });
    expect(mocks.rpc).toHaveBeenCalledWith(
      "dungeon_move_party",
      expect.objectContaining({ p_reveal: false }),
    );
  });

  test("roomId null saca al grupo de la sala (y no revela nada)", async () => {
    expect(await setParty({ worldSlug, dungeonId, roomId: null, revealOnEnter: true })).toEqual({
      ok: true,
    });
    expect(mocks.rpc).toHaveBeenCalledWith("dungeon_move_party", {
      p_playthrough_id: PLAYTHROUGH,
      p_dungeon_id: dungeonId,
      p_room_id: null,
      p_reveal: false,
    });
  });

  test("una sala de otra mazmorra (23514) es invalid", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "23514" } });
    expect(await setParty({ worldSlug, dungeonId, roomId, revealOnEnter: true })).toEqual({
      ok: false,
      error: errors.invalid,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("una partida de otro mundo (23503) y 42501 son failed", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "23503" } });
    expect(await setParty({ worldSlug, dungeonId, roomId, revealOnEnter: true })).toEqual({
      ok: false,
      error: errors.failed,
    });
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await setParty({ worldSlug, dungeonId, roomId, revealOnEnter: true })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("setFloorReveal", () => {
  test("«all» revela todas las salas del piso con un solo upsert, sin tocar puertas ni «visitada»", async () => {
    expect(await setFloorReveal({ worldSlug, floorId, mode: "all" })).toEqual({ ok: true });
    expect(writes()).toHaveLength(1);
    expect(first()).toMatchObject({
      table: "dungeon_room_states",
      op: "upsert",
      payload: [
        { playthrough_id: PLAYTHROUGH, room_id: ID(10), world_id: WORLD, revealed: true },
        { playthrough_id: PLAYTHROUGH, room_id: ID(11), world_id: WORLD, revealed: true },
      ],
      options: { onConflict: "playthrough_id,room_id" },
    });
    expect(JSON.stringify(first().payload)).not.toContain("visited");
    expect(mocks.calls.some((call) => call.table === "dungeon_door_states")).toBe(false);
  });

  test("busca las salas del piso en el mundo del GM", async () => {
    await setFloorReveal({ worldSlug, floorId, mode: "all" });
    const roomsRead = mocks.calls.find((call) => call.table === "dungeon_rooms");
    expect(roomsRead?.filters).toEqual([
      ["floor_id", floorId],
      ["world_id", WORLD],
    ]);
  });

  test("«none» oculta las salas del piso (sin borrar «visitada») y borra el estado de sus puertas", async () => {
    expect(await setFloorReveal({ worldSlug, floorId, mode: "none" })).toEqual({ ok: true });
    const [rooms, doors] = writes();
    expect(rooms).toMatchObject({
      table: "dungeon_room_states",
      op: "update",
      payload: { revealed: false },
    });
    expect(rooms?.filters).toEqual([
      ["playthrough_id", PLAYTHROUGH],
      ["world_id", WORLD],
      ["room_id", [ID(10), ID(11)].join(",")],
    ]);
    expect(doors).toMatchObject({ table: "dungeon_door_states", op: "delete" });
    expect(doors?.filters).toEqual([
      ["playthrough_id", PLAYTHROUGH],
      ["world_id", WORLD],
      ["door_id", [ID(20), ID(21), ID(22)].join(",")],
    ]);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  test("«none» en un piso con muchas puertas las borra en tandas para no armar una URL gigante", async () => {
    mocks.rows.dungeon_doors = Array.from({ length: 250 }, (_v, i) => ({ id: ID(1000 + i) }));
    expect(await setFloorReveal({ worldSlug, floorId, mode: "none" })).toEqual({ ok: true });
    const deletes = writes().filter((call) => call.op === "delete");
    expect(deletes).toHaveLength(3);
    const ids = deletes.flatMap((call) => (call.filters[2]?.[1] ?? "").split(","));
    expect(ids).toHaveLength(250);
    expect(new Set(ids).size).toBe(250);
  });

  test("un piso que no existe (o de otro mundo) es failed sin escribir", async () => {
    mocks.rows.dungeon_floors = [];
    expect(await setFloorReveal({ worldSlug, floorId, mode: "all" })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(writes()).toEqual([]);
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("un piso sin salas ni puertas sale bien sin escribir", async () => {
    mocks.rows.dungeon_rooms = [];
    mocks.rows.dungeon_doors = [];
    expect(await setFloorReveal({ worldSlug, floorId, mode: "all" })).toEqual({ ok: true });
    expect(await setFloorReveal({ worldSlug, floorId, mode: "none" })).toEqual({ ok: true });
    expect(writes()).toEqual([]);
  });

  test("un error al revelar las salas se traduce y no refresca", async () => {
    mocks.errors["dungeon_room_states.upsert"] = { code: "23503" };
    expect(await setFloorReveal({ worldSlug, floorId, mode: "all" })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("«none»: si falla el borrado de puertas avisa del error y no refresca", async () => {
    mocks.errors["dungeon_door_states.delete"] = { code: "42501" };
    expect(await setFloorReveal({ worldSlug, floorId, mode: "none" })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("«none»: si falla al ocultar las salas no toca las puertas", async () => {
    mocks.errors["dungeon_room_states.update"] = { code: "23514" };
    expect(await setFloorReveal({ worldSlug, floorId, mode: "none" })).toEqual({
      ok: false,
      error: errors.invalid,
    });
    expect(mocks.calls.some((call) => call.table === "dungeon_door_states")).toBe(false);
  });

  test("un error al leer el piso es failed", async () => {
    mocks.errors["dungeon_floors.select"] = { code: "XX000" };
    expect(await setFloorReveal({ worldSlug, floorId, mode: "all" })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(writes()).toEqual([]);
  });
});

describe("restorePlay", () => {
  test("escribe solo salas existentes, borra puertas hidden y mueve sin revelar", async () => {
    expect(
      await restorePlay({
        worldSlug,
        dungeonId,
        rooms: [
          { roomId: ID(10), revealed: true, visited: false },
          { roomId: ID(99), revealed: true, visited: true },
        ],
        doors: [
          { doorId: ID(20), state: "open" },
          { doorId: ID(21), state: "hidden" },
        ],
        pins: [],
        party: { roomId: ID(10) },
      }),
    ).toEqual({ ok: true });

    const [roomWrite, doorUpsert, doorDelete] = writes();
    expect(roomWrite).toMatchObject({
      table: "dungeon_room_states",
      op: "upsert",
      payload: [
        {
          playthrough_id: PLAYTHROUGH,
          world_id: WORLD,
          room_id: ID(10),
          revealed: true,
          visited: false,
        },
      ],
    });
    expect(doorUpsert).toMatchObject({
      table: "dungeon_door_states",
      op: "upsert",
      payload: [{ playthrough_id: PLAYTHROUGH, world_id: WORLD, door_id: ID(20), state: "open" }],
    });
    expect(doorDelete).toMatchObject({
      table: "dungeon_door_states",
      op: "delete",
      filters: [
        ["playthrough_id", PLAYTHROUGH],
        ["world_id", WORLD],
        ["door_id", ID(21)],
      ],
    });
    expect(mocks.rpc).toHaveBeenCalledWith("dungeon_move_party", {
      p_playthrough_id: PLAYTHROUGH,
      p_dungeon_id: dungeonId,
      p_room_id: ID(10),
      p_reveal: false,
    });
  });

  test("no toca la base si el usuario no es GM", async () => {
    mocks.getWorldContext.mockResolvedValue({ ...gmWorld, myRole: "player" });
    expect(
      await restorePlay({
        worldSlug,
        dungeonId,
        rooms: [],
        doors: [],
        pins: [],
        party: null,
      }),
    ).toEqual({ ok: false, error: errors.onlyGm });
    expect(mocks.calls).toEqual([]);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
