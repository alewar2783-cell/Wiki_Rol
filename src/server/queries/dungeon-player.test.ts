import { beforeEach, describe, expect, test, vi } from "vitest";
import type { PlayerDungeon } from "@/lib/dungeons/player-types";
import { getPlayerDungeon, getPlayerPlaythrough, listPlayerDungeons } from "./dungeon-player";
import type { WorldContext } from "./worlds";

type Call = { table: string; select?: string; filters: string[][] };

const mocks = vi.hoisted(() => ({
  calls: [] as { table: string; select?: string; filters: string[][] }[],
  /** Filas que devuelve cada tabla (RLS ya aplicada). */
  rows: {} as Record<string, unknown[]>,
  errors: {} as Record<string, { code?: string }>,
  rpcCalls: [] as { fn: string; args: Record<string, unknown> }[],
  rpcResult: { data: null, error: null } as { data: unknown; error: { code?: string } | null },
  viewAs: null as { id: string; label: string } | null,
}));

function chain(table: string) {
  const call: Call = { table, filters: [] };
  mocks.calls.push(call);
  const proxy: Record<string, unknown> = {};
  proxy.select = (columns: string) => {
    call.select = columns;
    return proxy;
  };
  for (const method of ["eq", "in"]) {
    proxy[method] = (column: string, value: unknown) => {
      call.filters.push([column, String(value)]);
      return proxy;
    };
  }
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
  createSupabaseServerClient: async () => ({
    from: chain,
    rpc: (fn: string, args: Record<string, unknown>) => {
      mocks.rpcCalls.push({ fn, args });
      return Promise.resolve(mocks.rpcResult);
    },
  }),
}));
vi.mock("@/server/queries/view-as", () => ({ getViewAs: async () => mocks.viewAs }));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WORLD = ID(1);
const DUNGEON = ID(2);
const FLOOR = ID(3);
const PT_A = ID(10);
const PT_B = ID(11);
const PART_A = ID(20);
const PART_B = ID(21);

const player = (overrides: Partial<WorldContext> = {}): WorldContext => ({
  id: WORLD,
  name: "Mundo",
  slug: "mundo",
  myRole: "player",
  myUserId: "u1",
  myParticipations: [{ id: PART_A, label: "Lyra · Los Lobos", playthroughId: PT_A }],
  activeParticipationId: PART_A,
  currentPlaythrough: null,
  playthroughOptions: [],
  selectorPlaythroughs: [],
  viewAsOptions: [],
  ...overrides,
});

const gm = (overrides: Partial<WorldContext> = {}): WorldContext =>
  player({
    myRole: "gm",
    myParticipations: [],
    activeParticipationId: null,
    currentPlaythrough: { id: PT_B, name: "Otra" },
    ...overrides,
  });

const dungeonFor = (playthroughId: string): PlayerDungeon => ({
  dungeon: { id: DUNGEON, name: "Cripta" },
  playthroughId,
  floors: [{ id: FLOOR, name: "Piso", cols: 2, rows: 1, position: "a0" }],
  floorId: FLOOR,
  cols: 2,
  rows: 1,
  visible: "10",
  rooms: [],
  doors: [],
  pins: [],
  tokens: [],
  partyRoomId: null,
});

beforeEach(() => {
  mocks.calls.length = 0;
  mocks.rows = {};
  mocks.errors = {};
  mocks.rpcCalls.length = 0;
  mocks.rpcResult = { data: null, error: null };
  mocks.viewAs = null;
});

describe("getPlayerPlaythrough", () => {
  test("un jugador con participación activa: la de esa participación, sin tocar la base", async () => {
    expect(await getPlayerPlaythrough(player())).toEqual({ status: "ok", data: PT_A });
    expect(mocks.calls).toHaveLength(0);
  });

  test("sin activa: la más reciente de sus participaciones activas (misma regla que la niebla de mapas)", async () => {
    mocks.rows = {
      participations: [
        { playthrough_id: PT_A, joined_at: "2026-01-01T00:00:00Z" },
        { playthrough_id: PT_B, joined_at: "2026-03-01T00:00:00Z" },
      ],
    };
    const world = player({
      activeParticipationId: null,
      myParticipations: [
        { id: PART_A, label: "A", playthroughId: PT_A },
        { id: PART_B, label: "B", playthroughId: PT_B },
      ],
    });
    expect(await getPlayerPlaythrough(world)).toEqual({ status: "ok", data: PT_B });
    const call = mocks.calls[0];
    expect(call?.filters).toContainEqual(["world_id", WORLD]);
    expect(call?.filters).toContainEqual(["status", "active"]);
  });

  test("sin activa y con una sola: esa", async () => {
    mocks.rows = { participations: [{ playthrough_id: PT_A, joined_at: "2026-01-01T00:00:00Z" }] };
    expect(await getPlayerPlaythrough(player({ activeParticipationId: null }))).toEqual({
      status: "ok",
      data: PT_A,
    });
  });

  test("sin participaciones: none, sin tocar la base", async () => {
    const world = player({ activeParticipationId: null, myParticipations: [] });
    expect(await getPlayerPlaythrough(world)).toEqual({ status: "none" });
    expect(mocks.calls).toHaveLength(0);
  });

  test("sin activa y sin participaciones activas en la base: none", async () => {
    expect(await getPlayerPlaythrough(player({ activeParticipationId: null }))).toEqual({
      status: "none",
    });
  });

  test("un error de lectura es failed, no «sin partida»", async () => {
    mocks.errors = { participations: { code: "XX000" } };
    expect(await getPlayerPlaythrough(player({ activeParticipationId: null }))).toEqual({
      status: "failed",
    });
  });

  test("el GM sin «Ver como…» no usa la vista de jugador: none", async () => {
    expect(await getPlayerPlaythrough(gm())).toEqual({ status: "none" });
  });

  test("el GM con «Ver como…» usa la partida de esa participación (no la en curso)", async () => {
    mocks.viewAs = { id: PART_A, label: "Lyra" };
    mocks.rows = { participations: [{ playthrough_id: PT_A }] };
    expect(await getPlayerPlaythrough(gm())).toEqual({ status: "ok", data: PT_A });
    expect(mocks.calls[0]?.filters).toEqual(
      expect.arrayContaining([
        ["id", PART_A],
        ["world_id", WORLD],
      ]),
    );
  });

  test("«Ver como…» de una participación que ya no existe: none; con error de lectura: failed", async () => {
    mocks.viewAs = { id: PART_A, label: "Lyra" };
    expect(await getPlayerPlaythrough(gm())).toEqual({ status: "none" });
    mocks.errors = { participations: { code: "XX000" } };
    expect(await getPlayerPlaythrough(gm())).toEqual({ status: "failed" });
  });
});

describe("getPlayerDungeon", () => {
  test("llama a la función con la partida resuelta en el servidor y devuelve lo comprobado", async () => {
    mocks.rpcResult = { data: dungeonFor(PT_A), error: null };
    expect(await getPlayerDungeon(player(), DUNGEON, FLOOR)).toEqual({
      status: "ok",
      data: dungeonFor(PT_A),
    });
    expect(mocks.rpcCalls).toEqual([
      {
        fn: "get_player_dungeon",
        args: { p_dungeon_id: DUNGEON, p_playthrough_id: PT_A, p_floor_id: FLOOR },
      },
    ]);
  });

  test("sin piso pedido (o con uno que no es un id): p_floor_id null", async () => {
    mocks.rpcResult = { data: dungeonFor(PT_A), error: null };
    await getPlayerDungeon(player(), DUNGEON);
    await getPlayerDungeon(player(), DUNGEON, "no-es-un-id");
    expect(mocks.rpcCalls.map((call) => call.args.p_floor_id)).toEqual([null, null]);
  });

  test("el GM con «Ver como…» mira con la partida de esa participación", async () => {
    mocks.viewAs = { id: PART_A, label: "Lyra" };
    mocks.rows = { participations: [{ playthrough_id: PT_A }] };
    mocks.rpcResult = { data: dungeonFor(PT_A), error: null };
    expect((await getPlayerDungeon(gm(), DUNGEON)).status).toBe("ok");
    expect(mocks.rpcCalls[0]?.args.p_playthrough_id).toBe(PT_A);
  });

  test("el GM sin «Ver como…»: none y no llama a la función", async () => {
    expect(await getPlayerDungeon(gm(), DUNGEON)).toEqual({ status: "none" });
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  test("un id de mazmorra que no es un id: none y no llama a la función", async () => {
    expect(await getPlayerDungeon(player(), "xyz")).toEqual({ status: "none" });
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  test("null (nada visible) es none; el permiso denegado también", async () => {
    mocks.rpcResult = { data: null, error: null };
    expect(await getPlayerDungeon(player(), DUNGEON)).toEqual({ status: "none" });
    mocks.rpcResult = { data: null, error: { code: "42501" } };
    expect(await getPlayerDungeon(player(), DUNGEON)).toEqual({ status: "none" });
  });

  test("cualquier otro error de lectura es failed, distinto de «nada visible»", async () => {
    mocks.rpcResult = { data: null, error: { code: "XX000" } };
    expect(await getPlayerDungeon(player(), DUNGEON)).toEqual({ status: "failed" });
  });

  test("una respuesta con otra forma es failed", async () => {
    mocks.rpcResult = { data: { dungeon: { id: DUNGEON } }, error: null };
    expect(await getPlayerDungeon(player(), DUNGEON)).toEqual({ status: "failed" });
  });

  test("una respuesta de OTRA partida o de otra mazmorra nunca se entrega", async () => {
    mocks.rpcResult = { data: dungeonFor(PT_B), error: null };
    expect(await getPlayerDungeon(player(), DUNGEON)).toEqual({ status: "failed" });
    mocks.rpcResult = { data: dungeonFor(PT_A), error: null };
    expect(await getPlayerDungeon(player(), ID(99))).toEqual({ status: "failed" });
  });

  test("un error al elegir la partida es failed y no llama a la función", async () => {
    mocks.errors = { participations: { code: "XX000" } };
    expect(await getPlayerDungeon(player({ activeParticipationId: null }), DUNGEON)).toEqual({
      status: "failed",
    });
    expect(mocks.rpcCalls).toHaveLength(0);
  });
});

describe("listPlayerDungeons", () => {
  test("devuelve las mazmorras visibles de la partida del jugador", async () => {
    mocks.rpcResult = { data: [{ id: DUNGEON, name: "Cripta" }], error: null };
    expect(await listPlayerDungeons(player())).toEqual({
      status: "ok",
      data: [{ id: DUNGEON, name: "Cripta" }],
    });
    expect(mocks.rpcCalls).toEqual([
      { fn: "list_player_dungeons", args: { p_playthrough_id: PT_A } },
    ]);
  });

  test("sin nada visible (lista vacía o null): ok con lista vacía", async () => {
    mocks.rpcResult = { data: [], error: null };
    expect(await listPlayerDungeons(player())).toEqual({ status: "ok", data: [] });
    mocks.rpcResult = { data: null, error: null };
    expect(await listPlayerDungeons(player())).toEqual({ status: "ok", data: [] });
  });

  test("sin partida (el GM sin «Ver como…»): ok vacío, sin llamar a la función", async () => {
    expect(await listPlayerDungeons(gm())).toEqual({ status: "ok", data: [] });
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  test("un error de lectura es failed (no «lista vacía»); permiso denegado sí es vacío", async () => {
    mocks.rpcResult = { data: null, error: { code: "XX000" } };
    expect(await listPlayerDungeons(player())).toEqual({ status: "failed" });
    mocks.rpcResult = { data: null, error: { code: "42501" } };
    expect(await listPlayerDungeons(player())).toEqual({ status: "ok", data: [] });
  });

  test("una respuesta con otra forma es failed", async () => {
    mocks.rpcResult = { data: [{ id: 5 }], error: null };
    expect(await listPlayerDungeons(player())).toEqual({ status: "failed" });
  });
});
