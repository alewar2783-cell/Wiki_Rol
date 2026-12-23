import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { esDungeons } from "@/i18n/dungeons";
import {
  addToken,
  clearDungeonFog,
  moveToken,
  removeToken,
  saveDungeonFog,
} from "./dungeon-tokens";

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
  /** Error de la base por operación: "tabla.op" (p. ej. "dungeon_tokens.insert"). */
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
const DUNGEON = ID(2);
const floorId = ID(3);
const PLAYTHROUGH = ID(7);
const tokenId = ID(8);
const participationId = ID(9);

/** El piso real: 4 × 3 casillas = 12 símbolos de niebla. */
const COLS = 4;
const ROWS = 3;
const REAL_CELLS = "012000000120";

const gmWorld = {
  id: WORLD,
  myRole: "gm",
  currentPlaythrough: { id: PLAYTHROUGH, name: "Los Lobos" },
};

const errors = esDungeons.errors;
const noPlaythrough = esDungeons.play.errors.noPlaythrough;

type Outcome = { ok: boolean; error?: string };

/** Cada acción con una entrada válida: para probar lo común a todas. */
const actions: [string, () => Promise<Outcome>][] = [
  ["saveDungeonFog", () => saveDungeonFog({ worldSlug, floorId, cells: REAL_CELLS })],
  ["clearDungeonFog", () => clearDungeonFog({ worldSlug, floorId })],
  [
    "addToken",
    () => addToken({ worldSlug, floorId, participationId, label: "Lyra", col: 1, row: 2 }),
  ],
  ["moveToken", () => moveToken({ worldSlug, tokenId, floorId, col: 3, row: 1 })],
  ["removeToken", () => removeToken({ worldSlug, tokenId })],
];

beforeEach(() => {
  mocks.calls = [];
  mocks.rows = {
    dungeon_floors: [{ id: floorId, dungeon_id: DUNGEON, cols: COLS, rows: ROWS }],
    dungeon_tokens: [{ id: tokenId }],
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
      mocks.getViewAs.mockResolvedValue({ id: ID(99), label: "Ana" });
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
      "saveDungeonFog con un piso que no es UUID",
      () => saveDungeonFog({ worldSlug, floorId: "x", cells: REAL_CELLS }),
    ],
    [
      "saveDungeonFog con símbolos que no son 0/1/2",
      () => saveDungeonFog({ worldSlug, floorId, cells: "0123" }),
    ],
    ["saveDungeonFog con texto vacío", () => saveDungeonFog({ worldSlug, floorId, cells: "" })],
    [
      "saveDungeonFog con un texto más grande que el mayor piso",
      () => saveDungeonFog({ worldSlug, floorId, cells: "0".repeat(3601) }),
    ],
    [
      "saveDungeonFog sin worldSlug",
      () => saveDungeonFog({ worldSlug: "", floorId, cells: REAL_CELLS }),
    ],
    [
      "clearDungeonFog con un piso que no es UUID",
      () => clearDungeonFog({ worldSlug, floorId: "x" }),
    ],
    [
      "addToken con un piso que no es UUID",
      () =>
        addToken({ worldSlug, floorId: "x", participationId: null, label: "A", col: 0, row: 0 }),
    ],
    [
      "addToken con una participación que no es UUID",
      () =>
        addToken({ worldSlug, floorId, participationId: "x" as never, label: "A", col: 0, row: 0 }),
    ],
    [
      "addToken con la etiqueta vacía",
      () => addToken({ worldSlug, floorId, participationId: null, label: "   ", col: 0, row: 0 }),
    ],
    [
      "addToken con la etiqueta de más de 40 letras",
      () =>
        addToken({
          worldSlug,
          floorId,
          participationId: null,
          label: "a".repeat(41),
          col: 0,
          row: 0,
        }),
    ],
    [
      "addToken con una columna negativa",
      () => addToken({ worldSlug, floorId, participationId: null, label: "A", col: -1, row: 0 }),
    ],
    [
      "addToken con una fila fraccionaria",
      () => addToken({ worldSlug, floorId, participationId: null, label: "A", col: 0, row: 1.5 }),
    ],
    [
      "moveToken con una ficha que no es UUID",
      () => moveToken({ worldSlug, tokenId: "x", floorId, col: 0, row: 0 }),
    ],
    [
      "moveToken con una columna enorme",
      () => moveToken({ worldSlug, tokenId, floorId, col: 60, row: 0 }),
    ],
    [
      "moveToken con revealOnEnter que no es booleano",
      () => moveToken({ worldSlug, tokenId, floorId, col: 0, row: 0, revealOnEnter: 1 as never }),
    ],
    ["removeToken con una ficha que no es UUID", () => removeToken({ worldSlug, tokenId: "x" })],
  ])("%s no llama a la base", async (_n, run) => {
    expect(await run()).toEqual({ ok: false, error: errors.invalid });
    expect(mocks.calls).toEqual([]);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.getWorldContext).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("saveDungeonFog", () => {
  test("guarda la niebla con un upsert por partida y piso, con el tamaño y la mazmorra del piso real", async () => {
    expect(await saveDungeonFog({ worldSlug, floorId, cells: REAL_CELLS })).toEqual({ ok: true });
    expect(first()).toMatchObject({
      table: "dungeon_fog",
      op: "upsert",
      payload: {
        playthrough_id: PLAYTHROUGH,
        floor_id: floorId,
        world_id: WORLD,
        dungeon_id: DUNGEON,
        cols: COLS,
        rows: ROWS,
        cells: REAL_CELLS,
      },
      options: { onConflict: "playthrough_id,floor_id" },
    });
  });

  test("lee el tamaño del piso en el mundo del GM", async () => {
    await saveDungeonFog({ worldSlug, floorId, cells: REAL_CELLS });
    const read = mocks.calls.find((call) => call.table === "dungeon_floors");
    expect(read?.filters).toEqual([
      ["id", floorId],
      ["world_id", WORLD],
    ]);
  });

  test("un texto que no mide lo mismo que el piso real es invalid y no escribe", async () => {
    // 6 símbolos válidos: pasa zod, pero este piso mide 4 × 3 = 12
    expect(await saveDungeonFog({ worldSlug, floorId, cells: "012012" })).toEqual({
      ok: false,
      error: errors.invalid,
    });
    expect(await saveDungeonFog({ worldSlug, floorId, cells: `${REAL_CELLS}0` })).toEqual({
      ok: false,
      error: errors.invalid,
    });
    expect(writes()).toEqual([]);
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("las medidas y la partida salen del servidor aunque el cliente mande otras", async () => {
    await saveDungeonFog({
      worldSlug,
      floorId,
      cells: REAL_CELLS,
      cols: 6,
      rows: 2,
      playthroughId: ID(99),
    } as never);
    expect(first().payload).toMatchObject({
      playthrough_id: PLAYTHROUGH,
      cols: COLS,
      rows: ROWS,
    });
    expect(JSON.stringify(first().payload)).not.toContain(ID(99));
  });

  test("con todo «0» borra la fila de esa partida y ese piso en vez de guardar", async () => {
    expect(await saveDungeonFog({ worldSlug, floorId, cells: "0".repeat(COLS * ROWS) })).toEqual({
      ok: true,
    });
    expect(writes()).toHaveLength(1);
    expect(first()).toMatchObject({ table: "dungeon_fog", op: "delete" });
    expect(first().filters).toEqual([
      ["playthrough_id", PLAYTHROUGH],
      ["floor_id", floorId],
      ["world_id", WORLD],
    ]);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  test("con todo «0» y sin fila que borrar sale bien", async () => {
    mocks.written = [];
    expect(await saveDungeonFog({ worldSlug, floorId, cells: "0".repeat(COLS * ROWS) })).toEqual({
      ok: true,
    });
  });

  test("con todo «0» pero del largo equivocado es invalid y no borra", async () => {
    expect(await saveDungeonFog({ worldSlug, floorId, cells: "0".repeat(5) })).toEqual({
      ok: false,
      error: errors.invalid,
    });
    expect(writes()).toEqual([]);
  });

  test("un piso que no existe (o de otro mundo) es failed sin escribir", async () => {
    mocks.rows.dungeon_floors = [];
    expect(await saveDungeonFog({ worldSlug, floorId, cells: REAL_CELLS })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(writes()).toEqual([]);
  });

  test("un error al leer el piso es failed sin escribir", async () => {
    mocks.errors["dungeon_floors.select"] = { code: "XX000" };
    expect(await saveDungeonFog({ worldSlug, floorId, cells: REAL_CELLS })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(writes()).toEqual([]);
  });

  test("23514 de la base es invalid; 23503, 42501 y desconocidos son failed (sin refrescar)", async () => {
    mocks.errors["dungeon_fog.upsert"] = { code: "23514" };
    expect(await saveDungeonFog({ worldSlug, floorId, cells: REAL_CELLS })).toEqual({
      ok: false,
      error: errors.invalid,
    });
    for (const code of ["23503", "42501", "XX000"]) {
      mocks.errors["dungeon_fog.upsert"] = { code };
      expect(await saveDungeonFog({ worldSlug, floorId, cells: REAL_CELLS })).toEqual({
        ok: false,
        error: errors.failed,
      });
    }
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("sin filas devueltas por el upsert (la base no escribió nada) es failed", async () => {
    mocks.written = [];
    expect(await saveDungeonFog({ worldSlug, floorId, cells: REAL_CELLS })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("un error al borrar (todo «0») se traduce y no refresca", async () => {
    mocks.errors["dungeon_fog.delete"] = { code: "42501" };
    expect(await saveDungeonFog({ worldSlug, floorId, cells: "0".repeat(COLS * ROWS) })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("clearDungeonFog", () => {
  test("borra la fila de esa partida y ese piso", async () => {
    expect(await clearDungeonFog({ worldSlug, floorId })).toEqual({ ok: true });
    expect(first()).toMatchObject({ table: "dungeon_fog", op: "delete" });
    expect(first().filters).toEqual([
      ["playthrough_id", PLAYTHROUGH],
      ["floor_id", floorId],
      ["world_id", WORLD],
    ]);
  });

  test("un piso sin niebla (sin fila que borrar) sale bien", async () => {
    mocks.written = [];
    expect(await clearDungeonFog({ worldSlug, floorId })).toEqual({ ok: true });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  test("un error al borrar se traduce y no refresca", async () => {
    mocks.errors["dungeon_fog.delete"] = { code: "42501" };
    expect(await clearDungeonFog({ worldSlug, floorId })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("addToken", () => {
  const add = (overrides: Record<string, unknown> = {}) =>
    addToken({ worldSlug, floorId, participationId, label: "Lyra", col: 1, row: 2, ...overrides });

  test("inserta la ficha con el mundo, la partida y la mazmorra que decide el servidor", async () => {
    expect(await add()).toEqual({ ok: true });
    expect(first()).toMatchObject({
      table: "dungeon_tokens",
      op: "insert",
      payload: {
        world_id: WORLD,
        playthrough_id: PLAYTHROUGH,
        dungeon_id: DUNGEON,
        floor_id: floorId,
        participation_id: participationId,
        label: "Lyra",
        col: 1,
        row: 2,
      },
    });
  });

  test("una ficha suelta (sin participación) manda participation_id nulo", async () => {
    await add({ participationId: null, label: "Goblin" });
    expect(first().payload).toMatchObject({ participation_id: null, label: "Goblin" });
  });

  test("recorta los espacios de la etiqueta", async () => {
    await add({ label: "  Lyra  " });
    expect(first().payload).toMatchObject({ label: "Lyra" });
  });

  test("la partida y la mazmorra salen del servidor aunque el cliente mande otras", async () => {
    await add({ playthroughId: ID(98), dungeonId: ID(99) });
    expect(first().payload).toMatchObject({ playthrough_id: PLAYTHROUGH, dungeon_id: DUNGEON });
    expect(JSON.stringify(first().payload)).not.toContain(ID(98));
    expect(JSON.stringify(first().payload)).not.toContain(ID(99));
  });

  test("una casilla fuera del piso real es invalid y no escribe", async () => {
    expect(await add({ col: COLS })).toEqual({ ok: false, error: errors.invalid });
    expect(await add({ row: ROWS })).toEqual({ ok: false, error: errors.invalid });
    expect(writes()).toEqual([]);
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("la última casilla del piso sirve", async () => {
    expect(await add({ col: COLS - 1, row: ROWS - 1 })).toEqual({ ok: true });
  });

  test("un piso que no existe (o de otro mundo) es failed sin escribir", async () => {
    mocks.rows.dungeon_floors = [];
    expect(await add()).toEqual({ ok: false, error: errors.failed });
    expect(writes()).toEqual([]);
  });

  test("un jugador que ya tiene ficha (23505) recibe tokenExists", async () => {
    mocks.errors["dungeon_tokens.insert"] = { code: "23505" };
    expect(await add()).toEqual({
      ok: false,
      error: esDungeons.play.errors.tokenExists,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("el tope de fichas o una casilla fuera (23514) es invalid", async () => {
    mocks.errors["dungeon_tokens.insert"] = { code: "23514" };
    expect(await add()).toEqual({ ok: false, error: errors.invalid });
  });

  test("una participación de otra partida (23503) o 42501 son failed", async () => {
    for (const code of ["23503", "42501"]) {
      mocks.errors["dungeon_tokens.insert"] = { code };
      expect(await add()).toEqual({ ok: false, error: errors.failed });
    }
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("sin filas devueltas es failed", async () => {
    mocks.written = [];
    expect(await add()).toEqual({ ok: false, error: errors.failed });
  });
});

describe("moveToken", () => {
  test("llama a dungeon_move_token con la ficha, el piso y la casilla, sin revelar por defecto", async () => {
    expect(await moveToken({ worldSlug, tokenId, floorId, col: 3, row: 1 })).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith("dungeon_move_token", {
      p_token_id: tokenId,
      p_floor_id: floorId,
      p_col: 3,
      p_row: 1,
      p_reveal: false,
    });
  });

  test("con revealOnEnter pide revelar la sala de la casilla", async () => {
    await moveToken({ worldSlug, tokenId, floorId, col: 0, row: 0, revealOnEnter: true });
    expect(mocks.rpc).toHaveBeenCalledWith(
      "dungeon_move_token",
      expect.objectContaining({ p_reveal: true }),
    );
  });

  test("comprueba que la ficha es de la partida en curso y del mundo del GM antes de moverla", async () => {
    await moveToken({ worldSlug, tokenId, floorId, col: 3, row: 1 });
    const read = mocks.calls.find((call) => call.table === "dungeon_tokens");
    expect(read?.op).toBe("select");
    expect(read?.filters).toEqual([
      ["id", tokenId],
      ["playthrough_id", PLAYTHROUGH],
      ["world_id", WORLD],
    ]);
    expect(writes()).toEqual([]);
  });

  test("una ficha de otra partida (o que no existe) es failed y no mueve nada", async () => {
    mocks.rows.dungeon_tokens = [];
    expect(await moveToken({ worldSlug, tokenId, floorId, col: 3, row: 1 })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("un error al leer la ficha es failed y no mueve nada", async () => {
    mocks.errors["dungeon_tokens.select"] = { code: "XX000" };
    expect(await moveToken({ worldSlug, tokenId, floorId, col: 3, row: 1 })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("una casilla fuera del piso (23514) es invalid y no refresca", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "23514" } });
    expect(await moveToken({ worldSlug, tokenId, floorId, col: 3, row: 1 })).toEqual({
      ok: false,
      error: errors.invalid,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("un piso de otra mazmorra (23503) y 42501 son failed", async () => {
    for (const code of ["23503", "42501"]) {
      mocks.rpc.mockResolvedValue({ data: null, error: { code } });
      expect(await moveToken({ worldSlug, tokenId, floorId, col: 3, row: 1 })).toEqual({
        ok: false,
        error: errors.failed,
      });
    }
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("removeToken", () => {
  test("borra la ficha, solo si es de esa partida y ese mundo", async () => {
    expect(await removeToken({ worldSlug, tokenId })).toEqual({ ok: true });
    expect(first()).toMatchObject({ table: "dungeon_tokens", op: "delete" });
    expect(first().filters).toEqual([
      ["id", tokenId],
      ["playthrough_id", PLAYTHROUGH],
      ["world_id", WORLD],
    ]);
  });

  test("sin filas borradas (no existe, es de otra partida o RLS la dejó) es failed", async () => {
    mocks.written = [];
    expect(await removeToken({ worldSlug, tokenId })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("un error de la base se traduce y no refresca", async () => {
    mocks.errors["dungeon_tokens.delete"] = { code: "42501" };
    expect(await removeToken({ worldSlug, tokenId })).toEqual({
      ok: false,
      error: errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});
