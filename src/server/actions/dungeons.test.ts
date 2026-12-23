import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { esDungeons } from "@/i18n/dungeons";
import { generateFloor } from "@/lib/dungeons/generator";
import type { RoomType } from "@/lib/dungeons/types";
import {
  addContentToRooms,
  generateRoomContent as buildRoomContent,
  roomContentPayload,
} from "@/lib/dungeons/room-content";
import {
  createDungeon,
  createFloor,
  createRoom,
  deleteDoor,
  deleteDungeon,
  deleteFloor,
  deletePin,
  deleteRoom,
  generateFloorContent,
  generateRoomContent,
  loadDungeonEmbed,
  moveFloor,
  savePin,
  setDoor,
  updateDungeon,
  updateFloor,
  updateRoom,
  updateRoomRect,
} from "./dungeons";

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
  /** Lecturas encoladas por tabla: la primera se usa en el primer SELECT, y así. Si no hay, vale `rows`. */
  seq: {} as Record<string, unknown[][]>,
  /** Filas que devuelve una escritura con `.select("id")` (vacío: RLS no dejó cambiar ninguna). */
  written: [{ id: "fila" }] as unknown[],
  /** Error de la base por operación: "tabla.op" (p. ej. "dungeon_rooms.insert"). */
  errors: {} as Record<string, { code?: string; message?: string }>,
  rpc: vi.fn(),
  refresh: vi.fn(),
  revalidatePath: vi.fn(),
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  getDungeon: vi.fn(),
  getFloorContent: vi.fn(),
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
    return { data: mocks.seq[table]?.shift() ?? mocks.rows[table] ?? [], error: null };
  };
  proxy.maybeSingle = () => {
    const { data, error } = result();
    return Promise.resolve({ data: (data as unknown[] | null)?.[0] ?? null, error });
  };
  proxy.then = (resolve: (value: unknown) => void) => resolve(result());
  return proxy;
}

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath, refresh: mocks.refresh }));
vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/dungeons", () => ({
  getDungeon: mocks.getDungeon,
  getFloorContent: mocks.getFloorContent,
}));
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

const roomFields = {
  name: "Sala del trono",
  room_type: "boss" as const,
  danger: "high" as const,
  light: "dim" as const,
  length_text: "10 m",
  width_text: "",
  height_text: "",
  read_aloud: "",
  description: "",
  gm_notes: "",
};
const pinFields = {
  dx: 1,
  dy: 2,
  kind: "enemy" as const,
  label: "Goblin",
  quantity: 3,
  notes: "",
  target_page_id: null,
  target_floor_id: null,
};

/** Cada acción con una entrada válida: para probar lo común a todas. */
const actions: [string, () => Promise<{ ok: boolean; error?: string }>][] = [
  ["createDungeon", () => createDungeon({ worldSlug, name: "Cripta" })],
  ["updateDungeon", () => updateDungeon({ worldSlug, dungeonId, name: "Cripta", description: "" })],
  ["deleteDungeon", () => deleteDungeon({ worldSlug, dungeonId, confirmName: "Cripta" })],
  ["createFloor", () => createFloor({ worldSlug, dungeonId, name: "Piso 2", cols: 10, rows: 10 })],
  ["updateFloor", () => updateFloor({ worldSlug, floorId, name: "Piso 1", cols: 10, rows: 10 })],
  ["moveFloor", () => moveFloor({ worldSlug, floorId, direction: "up" })],
  ["deleteFloor", () => deleteFloor({ worldSlug, floorId })],
  ["createRoom", () => createRoom({ worldSlug, floorId, x: 0, y: 0, w: 3, h: 3 })],
  ["updateRoomRect", () => updateRoomRect({ worldSlug, roomId, x: 0, y: 0, w: 3, h: 3 })],
  ["updateRoom", () => updateRoom({ worldSlug, roomId, ...roomFields })],
  ["deleteRoom", () => deleteRoom({ worldSlug, roomId })],
  ["setDoor", () => setDoor({ worldSlug, floorId, x: 1, y: 1, side: "n", kind: "normal" })],
  ["deleteDoor", () => deleteDoor({ worldSlug, doorId })],
  ["savePin", () => savePin({ worldSlug, roomId, ...pinFields })],
  ["deletePin", () => deletePin({ worldSlug, pinId })],
  [
    "generateFloorContent",
    () => generateFloorContent({ worldSlug, floorId, roomCount: 5, seed: 7 }),
  ],
  ["generateRoomContent", () => generateRoomContent({ worldSlug, roomId, seed: 7 })],
];

beforeEach(() => {
  mocks.calls = [];
  mocks.rows = {
    dungeons: [{ name: "Cripta" }],
    // dos pisos: así borrar uno no es borrar el último
    dungeon_floors: [
      { id: floorId, dungeon_id: dungeonId, cols: 20, rows: 15, position: "a0" },
      { id: ID(99), dungeon_id: dungeonId, cols: 20, rows: 15, position: "a1" },
    ],
    dungeon_rooms: [{ room_type: "chamber", w: 4, h: 3 }],
  };
  mocks.seq = {};
  mocks.written = [{ id: "fila" }];
  mocks.errors = {};
  mocks.rpc.mockReset();
  mocks.rpc.mockResolvedValue({ data: null, error: null });
  mocks.refresh.mockClear();
  mocks.revalidatePath.mockClear();
  mocks.getViewAs.mockReset();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockReset();
  mocks.getWorldContext.mockResolvedValue({ id: WORLD, myRole: "gm" });
  mocks.getDungeon.mockReset();
  mocks.getFloorContent.mockReset();
});

/** Las escrituras en orden (tipadas con tres lugares para poder indexar sin `undefined`). */
const writes = () => mocks.calls.filter((c) => c.op !== "select") as [Call, Call, Call];

describe("permisos (comunes a todas las acciones)", () => {
  test.each(actions)("%s: un jugador recibe onlyGm sin tocar la base", async (_n, run) => {
    mocks.getWorldContext.mockResolvedValue({ id: WORLD, myRole: "player" });
    expect(await run()).toEqual({ ok: false, error: esDungeons.errors.onlyGm });
    expect(mocks.calls).toEqual([]);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test.each(actions)("%s: sin mundo recibe onlyGm", async (_n, run) => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect(await run()).toEqual({ ok: false, error: esDungeons.errors.onlyGm });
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

  test.each(actions)("%s: el GM termina bien y refresca", async (_n, run) => {
    expect(await run()).toMatchObject({ ok: true });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });
});

describe("entradas inválidas", () => {
  test.each([
    ["createRoom con ancho 0", () => createRoom({ worldSlug, floorId, x: 0, y: 0, w: 0, h: 3 })],
    [
      "createRoom con x negativa",
      () => createRoom({ worldSlug, floorId, x: -1, y: 0, w: 2, h: 3 }),
    ],
    [
      "createRoom con 61 de alto",
      () => createRoom({ worldSlug, floorId, x: 0, y: 0, w: 2, h: 61 }),
    ],
    [
      "createRoom con un id que no es UUID",
      () => createRoom({ worldSlug, floorId: "x", x: 0, y: 0, w: 2, h: 2 }),
    ],
    [
      "updateRoomRect con decimales",
      () => updateRoomRect({ worldSlug, roomId, x: 0.5, y: 0, w: 2, h: 2 }),
    ],
    ["createDungeon con nombre vacío", () => createDungeon({ worldSlug, name: "  " })],
    [
      "createFloor con 61 columnas",
      () => createFloor({ worldSlug, dungeonId, name: "P", cols: 61, rows: 5 }),
    ],
    [
      "setDoor con lado desconocido",
      () => setDoor({ worldSlug, floorId, x: 0, y: 0, side: "e" as never, kind: "normal" }),
    ],
    ["savePin con dx sin dy", () => savePin({ worldSlug, roomId, ...pinFields, dy: null })],
    [
      "generateFloorContent con 2 salas",
      () => generateFloorContent({ worldSlug, floorId, roomCount: 2, seed: 1 }),
    ],
    [
      "generateFloorContent con withContent que no es booleano",
      () =>
        generateFloorContent({
          worldSlug,
          floorId,
          roomCount: 5,
          seed: 1,
          withContent: 1 as never,
        }),
    ],
    [
      "generateRoomContent con un id que no es UUID",
      () => generateRoomContent({ worldSlug, roomId: "x" }),
    ],
    [
      "generateRoomContent con semilla negativa",
      () => generateRoomContent({ worldSlug, roomId, seed: -1 }),
    ],
    [
      "generateRoomContent con semilla decimal",
      () => generateRoomContent({ worldSlug, roomId, seed: 1.5 }),
    ],
  ])("%s no llama a la base", async (_n, run) => {
    expect(await run()).toEqual({ ok: false, error: esDungeons.errors.invalid });
    expect(mocks.calls).toEqual([]);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("errores de la base", () => {
  test("23P01 es overlap", async () => {
    mocks.errors["dungeon_rooms.insert"] = { code: "23P01" };
    expect(await createRoom({ worldSlug, floorId, x: 0, y: 0, w: 3, h: 3 })).toEqual({
      ok: false,
      error: esDungeons.errors.overlap,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("23P01 al mover una sala también es overlap", async () => {
    mocks.errors["dungeon_rooms.update"] = { code: "23P01" };
    expect(await updateRoomRect({ worldSlug, roomId, x: 0, y: 0, w: 3, h: 3 })).toEqual({
      ok: false,
      error: esDungeons.errors.overlap,
    });
  });

  test("23514 es invalid", async () => {
    mocks.errors["dungeon_rooms.insert"] = { code: "23514" };
    expect(await createRoom({ worldSlug, floorId, x: 0, y: 0, w: 3, h: 3 })).toEqual({
      ok: false,
      error: esDungeons.errors.invalid,
    });
  });

  test("42501 y los códigos desconocidos son failed", async () => {
    mocks.errors["dungeon_rooms.insert"] = { code: "42501" };
    expect(await createRoom({ worldSlug, floorId, x: 0, y: 0, w: 3, h: 3 })).toEqual({
      ok: false,
      error: esDungeons.errors.failed,
    });
    mocks.errors["dungeon_rooms.insert"] = { code: "XX000" };
    expect(await createRoom({ worldSlug, floorId, x: 0, y: 0, w: 3, h: 3 })).toEqual({
      ok: false,
      error: esDungeons.errors.failed,
    });
  });

  test.each([
    ["updateDungeon", () => updateDungeon({ worldSlug, dungeonId, name: "C", description: "" })],
    ["updateFloor", () => updateFloor({ worldSlug, floorId, name: "P", cols: 5, rows: 5 })],
    ["updateRoomRect", () => updateRoomRect({ worldSlug, roomId, x: 0, y: 0, w: 2, h: 2 })],
    ["updateRoom", () => updateRoom({ worldSlug, roomId, ...roomFields })],
    ["deleteFloor", () => deleteFloor({ worldSlug, floorId })],
    ["deleteRoom", () => deleteRoom({ worldSlug, roomId })],
    ["deleteDoor", () => deleteDoor({ worldSlug, doorId })],
    ["deletePin", () => deletePin({ worldSlug, pinId })],
    ["savePin (editar)", () => savePin({ worldSlug, roomId, pinId, ...pinFields })],
  ])("%s: 0 filas es un fallo y no refresca", async (_n, run) => {
    mocks.written = [];
    expect(await run()).toEqual({ ok: false, error: esDungeons.errors.failed });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("mazmorras", () => {
  test("createDungeon crea la mazmorra y su «Piso 1» de 20 × 15", async () => {
    const result = await createDungeon({ worldSlug, name: " Cripta ", description: "Vieja" });
    expect(result).toMatchObject({ ok: true, id: expect.any(String) });
    const [dungeon, floor] = writes();
    expect(dungeon).toMatchObject({
      table: "dungeons",
      op: "insert",
      payload: { world_id: WORLD, name: "Cripta", description: "Vieja" },
    });
    expect(floor).toMatchObject({
      table: "dungeon_floors",
      op: "insert",
      payload: { world_id: WORLD, name: esDungeons.firstFloorName, cols: 20, rows: 15 },
    });
    const id = (dungeon.payload as { id: string }).id;
    expect((result as { id: string }).id).toBe(id);
    expect((floor.payload as { dungeon_id: string }).dungeon_id).toBe(id);
  });

  test("createDungeon respeta el tamaño pedido", async () => {
    await createDungeon({ worldSlug, name: "Cripta", cols: 30, rows: 40 });
    expect(writes()[1].payload).toMatchObject({ cols: 30, rows: 40 });
  });

  test("createDungeon: si falla el primer piso borra la mazmorra y devuelve el error", async () => {
    mocks.errors["dungeon_floors.insert"] = { code: "23514" };
    expect(await createDungeon({ worldSlug, name: "Cripta" })).toEqual({
      ok: false,
      error: esDungeons.errors.invalid,
    });
    const ops = writes().map((c) => `${c.table}.${c.op}`);
    expect(ops).toEqual(["dungeons.insert", "dungeon_floors.insert", "dungeons.delete"]);
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("createDungeon: si falla la mazmorra no crea piso", async () => {
    mocks.errors["dungeons.insert"] = { code: "23514" };
    expect(await createDungeon({ worldSlug, name: "Cripta" })).toMatchObject({ ok: false });
    expect(writes().map((c) => c.table)).toEqual(["dungeons"]);
  });

  test("updateDungeon manda page_id solo si viene", async () => {
    await updateDungeon({ worldSlug, dungeonId, name: "C", description: "d" });
    expect(writes()[0].payload).toEqual({ name: "C", description: "d" });
    await updateDungeon({ worldSlug, dungeonId, name: "C", description: "d", page_id: null });
    expect(writes()[1].payload).toEqual({ name: "C", description: "d", page_id: null });
    expect(writes()[0].filters).toEqual([
      ["id", dungeonId],
      ["world_id", WORLD],
    ]);
  });

  test("deleteDungeon exige que confirmName coincida con el nombre", async () => {
    expect(await deleteDungeon({ worldSlug, dungeonId, confirmName: "otra" })).toEqual({
      ok: false,
      error: esDungeons.errors.nameMismatch,
    });
    expect(writes()).toEqual([]);
    expect(await deleteDungeon({ worldSlug, dungeonId, confirmName: " Cripta " })).toEqual({
      ok: true,
    });
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toMatchObject({ table: "dungeons", op: "delete" });
  });

  test("deleteDungeon de una mazmorra que no existe es failed", async () => {
    mocks.rows.dungeons = [];
    expect(await deleteDungeon({ worldSlug, dungeonId, confirmName: "Cripta" })).toEqual({
      ok: false,
      error: esDungeons.errors.failed,
    });
    expect(writes()).toEqual([]);
  });
});

describe("pisos", () => {
  test("createFloor agrega al final: la clave es posterior a la del último piso", async () => {
    mocks.rows.dungeon_floors = [{ position: "a3" }];
    expect(
      await createFloor({ worldSlug, dungeonId, name: "Piso 4", cols: 8, rows: 9 }),
    ).toMatchObject({
      ok: true,
      id: expect.any(String),
    });
    const insert = writes()[0];
    expect(insert.payload).toMatchObject({
      world_id: WORLD,
      dungeon_id: dungeonId,
      name: "Piso 4",
      cols: 8,
      rows: 9,
    });
    const position = (insert.payload as { position: string }).position;
    expect(position > "a3").toBe(true);
  });

  test("createFloor en una mazmorra sin pisos usa la primera clave", async () => {
    mocks.rows.dungeon_floors = [];
    await createFloor({ worldSlug, dungeonId, name: "Piso 1", cols: 8, rows: 9 });
    expect((writes()[0].payload as { position: string }).position).toBe("a0");
  });

  test("updateFloor cambia nombre y tamaño", async () => {
    await updateFloor({ worldSlug, floorId, name: " Sótano ", cols: 12, rows: 13 });
    expect(writes()[0]).toMatchObject({
      table: "dungeon_floors",
      op: "update",
      payload: { name: "Sótano", cols: 12, rows: 13 },
    });
  });

  describe("deleteFloor", () => {
    test("no borra el único piso de la mazmorra", async () => {
      mocks.seq.dungeon_floors = [[{ dungeon_id: dungeonId }], [{ id: floorId }]];
      expect(await deleteFloor({ worldSlug, floorId })).toEqual({
        ok: false,
        error: esDungeons.errors.lastFloor,
      });
      expect(writes()).toEqual([]);
      expect(mocks.refresh).not.toHaveBeenCalled();
    });

    test("con otro piso en la mazmorra lo borra", async () => {
      expect(await deleteFloor({ worldSlug, floorId })).toEqual({ ok: true });
      expect(writes()[0]).toMatchObject({ table: "dungeon_floors", op: "delete" });
    });
  });

  describe("moveFloor", () => {
    type Sibling = { id: string; position: string };
    const floors = (...positions: string[]) =>
      positions.map((position, i) => ({ id: ID(100 + i), position })) as [
        Sibling,
        Sibling,
        Sibling,
      ];
    /** Primero se lee el piso (su mazmorra) y después los hermanos, en orden. */
    const withSiblings = (siblings: { id: string; position: string }[]) => {
      mocks.seq.dungeon_floors = [[{ dungeon_id: dungeonId }], siblings];
    };

    test("subir cambia de lugar con el vecino de arriba", async () => {
      const siblings = floors("a0", "a1", "a2");
      withSiblings(siblings);
      expect(await moveFloor({ worldSlug, floorId: siblings[2].id, direction: "up" })).toEqual({
        ok: true,
      });
      const key = (writes()[0].payload as { position: string }).position;
      expect(writes()[0].filters).toContainEqual(["id", siblings[2].id]);
      expect(key > "a0" && key < "a1").toBe(true);
    });

    test("bajar cambia de lugar con el vecino de abajo", async () => {
      const siblings = floors("a0", "a1", "a2");
      withSiblings(siblings);
      expect(await moveFloor({ worldSlug, floorId: siblings[0].id, direction: "down" })).toEqual({
        ok: true,
      });
      const key = (writes()[0].payload as { position: string }).position;
      expect(key > "a1" && key < "a2").toBe(true);
    });

    test("subir el primero de la lista no cambia nada", async () => {
      const siblings = floors("a0", "a1");
      withSiblings(siblings);
      expect(await moveFloor({ worldSlug, floorId: siblings[0].id, direction: "up" })).toEqual({
        ok: true,
      });
      expect(writes()).toEqual([]);
    });

    test("bajar el penúltimo lo deja al final", async () => {
      const siblings = floors("a0", "a1");
      withSiblings(siblings);
      await moveFloor({ worldSlug, floorId: siblings[0].id, direction: "down" });
      expect((writes()[0].payload as { position: string }).position > "a1").toBe(true);
    });
  });
});

describe("salas", () => {
  test("createRoom inserta con el mundo, el piso y el rectángulo", async () => {
    const result = await createRoom({
      worldSlug,
      floorId,
      x: 2,
      y: 3,
      w: 4,
      h: 5,
      room_type: "treasure",
    });
    expect(result).toMatchObject({ ok: true, id: expect.any(String) });
    expect(writes()[0]).toMatchObject({
      table: "dungeon_rooms",
      op: "insert",
      payload: {
        world_id: WORLD,
        floor_id: floorId,
        x: 2,
        y: 3,
        w: 4,
        h: 5,
        room_type: "treasure",
      },
    });
    expect((result as { id: string }).id).toBe((writes()[0].payload as { id: string }).id);
  });

  test("createRoom crea la sala sin nombre (la pantalla muestra «Sala»)", async () => {
    await createRoom({ worldSlug, floorId, x: 0, y: 0, w: 2, h: 2 });
    expect(writes()[0].payload).toMatchObject({ name: "" });
    expect(writes()[0].payload).not.toHaveProperty("room_type");
  });

  test("updateRoomRect solo manda el rectángulo", async () => {
    await updateRoomRect({ worldSlug, roomId, x: 1, y: 2, w: 3, h: 4 });
    expect(writes()[0]).toMatchObject({
      table: "dungeon_rooms",
      op: "update",
      payload: { x: 1, y: 2, w: 3, h: 4 },
    });
    expect(writes()[0].filters).toEqual([
      ["id", roomId],
      ["world_id", WORLD],
    ]);
  });

  test("updateRoom manda la ficha sin ids ni rectángulo", async () => {
    await updateRoom({ worldSlug, roomId, ...roomFields });
    expect(writes()[0].payload).toEqual(roomFields);
  });

  test('updateRoom con nombre vacío escribe name: ""', async () => {
    expect(await updateRoom({ worldSlug, roomId, ...roomFields, name: " " })).toEqual({ ok: true });
    expect(writes()[0].payload).toMatchObject({ name: "" });
  });

  test("deleteRoom borra la sala", async () => {
    expect(await deleteRoom({ worldSlug, roomId })).toEqual({ ok: true });
    expect(writes()[0]).toMatchObject({ table: "dungeon_rooms", op: "delete" });
  });
});

describe("puertas", () => {
  test("setDoor hace upsert por (piso, x, y, lado) y devuelve el id", async () => {
    mocks.written = [{ id: doorId }];
    expect(await setDoor({ worldSlug, floorId, x: 3, y: 4, side: "w", kind: "locked" })).toEqual({
      ok: true,
      id: doorId,
    });
    expect(writes()[0]).toMatchObject({
      table: "dungeon_doors",
      op: "upsert",
      payload: { world_id: WORLD, floor_id: floorId, x: 3, y: 4, side: "w", kind: "locked" },
      options: { onConflict: "floor_id,x,y,side" },
    });
  });

  test("setDoor: una puerta inválida (23514) es invalid", async () => {
    mocks.errors["dungeon_doors.upsert"] = { code: "23514" };
    expect(await setDoor({ worldSlug, floorId, x: 3, y: 4, side: "w", kind: "normal" })).toEqual({
      ok: false,
      error: esDungeons.errors.invalid,
    });
  });

  test("deleteDoor borra la puerta", async () => {
    expect(await deleteDoor({ worldSlug, doorId })).toEqual({ ok: true });
    expect(writes()[0]).toMatchObject({ table: "dungeon_doors", op: "delete" });
  });
});

describe("pines", () => {
  test("savePin sin pinId crea con el mundo y la sala", async () => {
    const result = await savePin({ worldSlug, roomId, ...pinFields });
    expect(result).toMatchObject({ ok: true, id: expect.any(String) });
    expect(writes()[0]).toMatchObject({
      table: "dungeon_pins",
      op: "insert",
      payload: { world_id: WORLD, room_id: roomId, ...pinFields },
    });
  });

  test("savePin con pinId edita sin tocar la sala ni el mundo", async () => {
    expect(await savePin({ worldSlug, roomId, pinId, ...pinFields })).toEqual({
      ok: true,
      id: pinId,
    });
    expect(writes()[0]).toMatchObject({ table: "dungeon_pins", op: "update", payload: pinFields });
    expect(writes()[0].payload).not.toHaveProperty("room_id");
    expect(writes()[0].filters).toEqual([
      ["id", pinId],
      ["world_id", WORLD],
    ]);
  });

  test("savePin sin player_visible crea el pin oculto para los jugadores", async () => {
    await savePin({ worldSlug, roomId, ...pinFields });
    expect(writes()[0]?.payload).toMatchObject({ player_visible: false });
  });

  test("savePin con player_visible lo guarda al crear y al editar", async () => {
    await savePin({ worldSlug, roomId, ...pinFields, player_visible: true });
    expect(writes()[0]?.payload).toMatchObject({ player_visible: true });
    await savePin({ worldSlug, roomId, pinId, ...pinFields, player_visible: false });
    expect(writes()[1]?.payload).toMatchObject({ player_visible: false });
  });

  test("savePin al editar sin player_visible no lo toca", async () => {
    await savePin({ worldSlug, roomId, pinId, ...pinFields });
    expect(writes()[0]?.payload).not.toHaveProperty("player_visible");
  });

  test("savePin con un player_visible que no es booleano no llama a la base", async () => {
    expect(
      await savePin({ worldSlug, roomId, ...pinFields, player_visible: "si" as never }),
    ).toEqual({
      ok: false,
      error: esDungeons.errors.invalid,
    });
    expect(mocks.calls).toEqual([]);
  });

  test("deletePin borra el pin", async () => {
    expect(await deletePin({ worldSlug, pinId })).toEqual({ ok: true });
    expect(writes()[0]).toMatchObject({ table: "dungeon_pins", op: "delete" });
  });
});

describe("generateFloorContent", () => {
  const doorsOf = (generated: ReturnType<typeof generateFloor>) =>
    generated.doors.map((d) => ({ x: d.x, y: d.y, side: d.side, kind: d.kind }));

  test("con withContent en false llama a replace_floor_content con lo de generateFloor y nada más", async () => {
    const expected = generateFloor({ cols: 20, rows: 15, roomCount: 5, seed: 7 });
    const result = await generateFloorContent({
      worldSlug,
      floorId,
      roomCount: 5,
      seed: 7,
      withContent: false,
    });
    expect(result).toEqual({ ok: true, placed: expected.placed });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith("replace_floor_content", {
      p_floor_id: floorId,
      p_rooms: expected.rooms.map((r) => ({
        x: r.x,
        y: r.y,
        w: r.w,
        h: r.h,
        name: r.name,
        room_type: r.roomType,
      })),
      p_doors: doorsOf(expected),
    });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  test("por defecto (sin withContent) cada sala, pasillos incluidos, lleva su contenido", async () => {
    const expected = generateFloor({ cols: 20, rows: 15, roomCount: 5, seed: 7 });
    const result = await generateFloorContent({ worldSlug, floorId, roomCount: 5, seed: 7 });
    expect(result).toEqual({ ok: true, placed: expected.placed });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith("replace_floor_content", {
      p_floor_id: floorId,
      p_rooms: addContentToRooms(expected.rooms, 7).map(({ content, ...r }) => ({
        x: r.x,
        y: r.y,
        w: r.w,
        h: r.h,
        name: r.name,
        room_type: r.roomType,
        ...roomContentPayload(content),
      })),
      p_doors: doorsOf(expected),
    });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  test("withContent en true es lo mismo que no decir nada", async () => {
    await generateFloorContent({ worldSlug, floorId, roomCount: 5, seed: 7 });
    const byDefault = mocks.rpc.mock.calls[0];
    mocks.rpc.mockClear();
    await generateFloorContent({ worldSlug, floorId, roomCount: 5, seed: 7, withContent: true });
    expect(mocks.rpc.mock.calls[0]).toEqual(byDefault);
  });

  test("cada sala lleva las claves que la base espera", async () => {
    await generateFloorContent({ worldSlug, floorId, roomCount: 5, seed: 7 });
    const rooms = mocks.rpc.mock.calls[0]?.[1].p_rooms as Record<string, unknown>[];
    expect(rooms.length).toBeGreaterThan(0);
    for (const room of rooms) {
      expect(Object.keys(room).sort()).toEqual(
        [
          "danger",
          "description",
          "h",
          "height_text",
          "length_text",
          "light",
          "name",
          "pins",
          "read_aloud",
          "room_type",
          "w",
          "width_text",
          "x",
          "y",
        ].sort(),
      );
    }
  });

  test("un piso que no existe es failed y no llama al RPC", async () => {
    mocks.rows.dungeon_floors = [];
    expect(await generateFloorContent({ worldSlug, floorId, roomCount: 5, seed: 7 })).toEqual({
      ok: false,
      error: esDungeons.errors.failed,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("un error del RPC se traduce", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "23P01" } });
    expect(await generateFloorContent({ worldSlug, floorId, roomCount: 5, seed: 7 })).toEqual({
      ok: false,
      error: esDungeons.errors.overlap,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("generateRoomContent", () => {
  const expectedPayload = (
    seed: number,
    room: { roomType: RoomType; w: number; h: number } = { roomType: "chamber", w: 4, h: 3 },
  ) => roomContentPayload(buildRoomContent({ ...room, seed }));

  test("lee la sala del mundo y reemplaza su contenido con la semilla pedida", async () => {
    expect(await generateRoomContent({ worldSlug, roomId, seed: 7 })).toEqual({ ok: true });
    expect(mocks.calls).toHaveLength(1);
    expect(mocks.calls[0]).toMatchObject({ table: "dungeon_rooms", op: "select" });
    expect(mocks.calls[0]?.filters).toEqual([
      ["id", roomId],
      ["world_id", WORLD],
    ]);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith("replace_room_content", {
      p_room_id: roomId,
      p_content: expectedPayload(7),
    });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  test("usa el tipo y el tamaño de la sala guardada", async () => {
    mocks.rows.dungeon_rooms = [{ room_type: "boss", w: 6, h: 5 }];
    await generateRoomContent({ worldSlug, roomId, seed: 9 });
    expect(mocks.rpc).toHaveBeenCalledWith("replace_room_content", {
      p_room_id: roomId,
      p_content: expectedPayload(9, { roomType: "boss", w: 6, h: 5 }),
    });
  });

  test("sin semilla sortea una (con Math.random) y la usa", async () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      expect(await generateRoomContent({ worldSlug, roomId })).toEqual({ ok: true });
    } finally {
      random.mockRestore();
    }
    expect(mocks.rpc).toHaveBeenCalledWith("replace_room_content", {
      p_room_id: roomId,
      p_content: expectedPayload(1073741824),
    });
  });

  test("dos llamadas sin semilla sortean semillas distintas", async () => {
    await generateRoomContent({ worldSlug, roomId });
    await generateRoomContent({ worldSlug, roomId });
    const [first, second] = mocks.rpc.mock.calls;
    expect(first?.[1]).not.toEqual(second?.[1]);
  });

  test("una sala que no se ve (otro mundo o inexistente) es failed y no llama al RPC", async () => {
    mocks.rows.dungeon_rooms = [];
    expect(await generateRoomContent({ worldSlug, roomId, seed: 7 })).toEqual({
      ok: false,
      error: esDungeons.errors.failed,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("un tipo de sala desconocido es failed y no llama al RPC", async () => {
    mocks.rows.dungeon_rooms = [{ room_type: "zzz", w: 2, h: 2 }];
    expect(await generateRoomContent({ worldSlug, roomId, seed: 7 })).toEqual({
      ok: false,
      error: esDungeons.errors.failed,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("el error de la base se traduce y no refresca", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "23514" } });
    expect(await generateRoomContent({ worldSlug, roomId, seed: 7 })).toEqual({
      ok: false,
      error: esDungeons.errors.invalid,
    });
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await generateRoomContent({ worldSlug, roomId, seed: 7 })).toEqual({
      ok: false,
      error: esDungeons.errors.failed,
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("loadDungeonEmbed (bloque «Mazmorra» de una página)", () => {
  const floor = { id: floorId, name: "Piso 1", cols: 20, rows: 15, position: "a0" };
  const content = { rooms: [], doors: [], pins: [] };
  const dungeon = { id: dungeonId, name: "Cripta", description: "", page: null, floors: [floor] };

  test("un jugador recibe null sin tocar la base", async () => {
    mocks.getWorldContext.mockResolvedValue({ id: WORLD, myRole: "player" });
    expect(await loadDungeonEmbed(worldSlug, dungeonId)).toBeNull();
    expect(mocks.getDungeon).not.toHaveBeenCalled();
    expect(mocks.getFloorContent).not.toHaveBeenCalled();
    expect(mocks.calls).toEqual([]);
  });

  test("sin mundo o con el GM en «Ver como…» recibe null sin tocar la base", async () => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect(await loadDungeonEmbed(worldSlug, dungeonId)).toBeNull();
    mocks.getWorldContext.mockResolvedValue({ id: WORLD, myRole: "gm" });
    mocks.getViewAs.mockResolvedValue({ id: ID(9), label: "Ana" });
    expect(await loadDungeonEmbed(worldSlug, dungeonId)).toBeNull();
    expect(mocks.getDungeon).not.toHaveBeenCalled();
  });

  test("el GM recibe el nombre, el primer piso y su contenido", async () => {
    mocks.getDungeon.mockResolvedValue(dungeon);
    mocks.getFloorContent.mockResolvedValue(content);
    expect(await loadDungeonEmbed(worldSlug, dungeonId)).toEqual({
      name: "Cripta",
      floor,
      content,
    });
    expect(mocks.getDungeon).toHaveBeenCalledWith(WORLD, dungeonId);
    expect(mocks.getFloorContent).toHaveBeenCalledWith(WORLD, floorId);
  });

  test("una mazmorra que no existe o sin pisos es null", async () => {
    mocks.getDungeon.mockResolvedValue(null);
    expect(await loadDungeonEmbed(worldSlug, dungeonId)).toBeNull();
    mocks.getDungeon.mockResolvedValue({ ...dungeon, floors: [] });
    expect(await loadDungeonEmbed(worldSlug, dungeonId)).toBeNull();
    expect(mocks.getFloorContent).not.toHaveBeenCalled();
  });

  test("un fallo de la lectura no se propaga: null", async () => {
    mocks.getDungeon.mockRejectedValue(new Error("boom"));
    expect(await loadDungeonEmbed(worldSlug, dungeonId)).toBeNull();
  });
});
