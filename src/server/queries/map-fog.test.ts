import { beforeEach, describe, expect, test, vi } from "vitest";
import { createMask, packMask } from "@/lib/fog/mask";
import { getFogForViewer } from "./map-fog";
import type { WorldContext } from "./worlds";

const mocks = vi.hoisted(() => ({
  /** Filas de `map_fog` que devuelve la base (RLS ya aplicada: lo que el cliente de prueba "ve"). */
  fogRows: [] as Record<string, unknown>[],
  fogError: null as { code?: string } | null,
  /** Resultado de `participations ... maybeSingle()`. */
  participation: null as { playthrough_id: string } | null,
  viewAs: null as { id: string; label: string } | null,
  calls: [] as string[][],
}));

function chain(table: string) {
  const proxy: Record<string, unknown> = {};
  const handler =
    (name: string) =>
    (...args: unknown[]) => {
      mocks.calls.push([table, name, ...args.map(String)]);
      return proxy;
    };
  for (const name of ["select", "eq", "order"]) proxy[name] = handler(name);
  proxy.maybeSingle = () =>
    Promise.resolve({ data: table === "participations" ? mocks.participation : null, error: null });
  proxy.then = (resolve: (value: unknown) => void) =>
    resolve(
      table === "map_fog"
        ? { data: mocks.fogError ? null : mocks.fogRows, error: mocks.fogError }
        : { data: [], error: null },
    );
  return proxy;
}

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ from: chain }),
}));
vi.mock("@/server/queries/view-as", () => ({ getViewAs: async () => mocks.viewAs }));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WORLD = ID(1);
const MAP = ID(2);
const PT_A = ID(10);
const PT_B = ID(11);
const PT_C = ID(12);
const PART_A = ID(20);
const PART_B = ID(21);

const grid = { cols: 4, rows: 2, cell: 10 };
const maskOf = (revealed: boolean) => packMask(createMask(grid, revealed));

const fogRow = (playthroughId: string, updatedAt: string, mask = maskOf(false)) => ({
  playthrough_id: playthroughId,
  cols: grid.cols,
  rows: grid.rows,
  cell: grid.cell,
  mask,
  updated_at: updatedAt,
});

const baseWorld: WorldContext = {
  id: WORLD,
  name: "Mundo",
  slug: "mundo",
  myRole: "player",
  myUserId: "u1",
  myParticipations: [],
  activeParticipationId: null,
  currentPlaythrough: null,
  playthroughOptions: [],
  selectorPlaythroughs: [],
  viewAsOptions: [],
};

const gmWorld = (current: { id: string; name: string } | null = null): WorldContext => ({
  ...baseWorld,
  myRole: "gm",
  currentPlaythrough: current,
});

const playerWorld = (active: string | null): WorldContext => ({
  ...baseWorld,
  myParticipations: [
    { id: PART_A, label: "Lyra · A", playthroughId: PT_A },
    { id: PART_B, label: "Lyra · B", playthroughId: PT_B },
  ],
  activeParticipationId: active,
});

const LOBOS = { id: PT_A, name: "Los Lobos" };

beforeEach(() => {
  mocks.fogRows = [];
  mocks.fogError = null;
  mocks.participation = null;
  mocks.viewAs = null;
  mocks.calls = [];
});

describe("getFogForViewer: GM", () => {
  test("sin partida en curso: no hay nada que editar y no se lee la base", async () => {
    mocks.fogRows = [fogRow(PT_A, "2026-01-01T00:00:00Z")];
    expect(await getFogForViewer(gmWorld(), MAP)).toEqual({
      fog: null,
      editable: null,
      reason: "no-playthrough",
    });
    expect(mocks.calls).toEqual([]);
  });

  test("con partida en curso y sin fila: fog null y editable con la partida", async () => {
    const result = await getFogForViewer(gmWorld(LOBOS), MAP);
    expect(result).toEqual({
      fog: null,
      editable: { playthroughId: PT_A, playthroughName: "Los Lobos" },
      reason: null,
    });
  });

  test("con fila de la partida en curso: mode gm con todos los campos", async () => {
    mocks.fogRows = [fogRow(PT_A, "2026-02-01T00:00:00Z", maskOf(true))];
    const result = await getFogForViewer(gmWorld(LOBOS), MAP);
    expect(result.fog).toEqual({
      playthroughId: PT_A,
      cols: 4,
      rows: 2,
      cell: 10,
      mask: maskOf(true),
      updatedAt: "2026-02-01T00:00:00Z",
      mode: "gm",
    });
    expect(result.editable).toEqual({ playthroughId: PT_A, playthroughName: "Los Lobos" });
    expect(result.reason).toBeNull();
  });

  test("las filas de otras partidas nunca se eligen (el GM las ve todas por RLS)", async () => {
    mocks.fogRows = [fogRow(PT_B, "2026-09-01T00:00:00Z"), fogRow(PT_C, "2026-10-01T00:00:00Z")];
    const result = await getFogForViewer(gmWorld(LOBOS), MAP);
    expect(result.fog).toBeNull();
    expect(result.editable).not.toBeNull();
  });

  test("la consulta filtra por mapa y mundo y nombra sus columnas", async () => {
    await getFogForViewer(gmWorld(LOBOS), MAP);
    expect(mocks.calls).toContainEqual(["map_fog", "eq", "map_id", MAP]);
    expect(mocks.calls).toContainEqual(["map_fog", "eq", "world_id", WORLD]);
    const select = mocks.calls.find((c) => c[0] === "map_fog" && c[1] === "select");
    expect(select?.[2]).toBe("playthrough_id, cols, rows, cell, mask, updated_at");
  });

  test("un error de la base da una forma estable con failed, conservando lo editable", async () => {
    mocks.fogError = { code: "XX000" };
    const result = await getFogForViewer(gmWorld(LOBOS), MAP);
    expect(result).toEqual({
      fog: null,
      editable: { playthroughId: PT_A, playthroughName: "Los Lobos" },
      reason: null,
      failed: true,
    });
  });

  test("una lectura que sale bien no lleva la clave failed", async () => {
    mocks.fogRows = [fogRow(PT_A, "2026-02-01T00:00:00Z")];
    expect(await getFogForViewer(gmWorld(LOBOS), MAP)).not.toHaveProperty("failed");
    expect(await getFogForViewer(gmWorld(LOBOS), ID(98))).not.toHaveProperty("failed");
  });
});

describe("getFogForViewer: GM en «Ver como…»", () => {
  test("usa la partida de la participación simulada: mode player, sin editable", async () => {
    mocks.viewAs = { id: PART_B, label: "Lyra · B" };
    mocks.participation = { playthrough_id: PT_B };
    mocks.fogRows = [fogRow(PT_A, "2026-12-01T00:00:00Z"), fogRow(PT_B, "2026-01-01T00:00:00Z")];
    const result = await getFogForViewer(gmWorld(LOBOS), MAP);
    expect(result.fog).toMatchObject({ playthroughId: PT_B, mode: "player" });
    expect(result.editable).toBeNull();
    expect(result.reason).toBe("view-as");
    expect(mocks.calls).toContainEqual(["participations", "eq", "id", PART_B]);
    expect(mocks.calls).toContainEqual(["participations", "eq", "world_id", WORLD]);
  });

  test("si la partida simulada no tiene niebla: mapa entero (fog null), nunca la del GM", async () => {
    mocks.viewAs = { id: PART_B, label: "Lyra · B" };
    mocks.participation = { playthrough_id: PT_B };
    mocks.fogRows = [fogRow(PT_A, "2026-12-01T00:00:00Z")];
    expect(await getFogForViewer(gmWorld(LOBOS), MAP)).toEqual({
      fog: null,
      editable: null,
      reason: "view-as",
    });
  });

  test("un error de lectura de la niebla en «Ver como…» marca failed", async () => {
    mocks.viewAs = { id: PART_B, label: "Lyra · B" };
    mocks.participation = { playthrough_id: PT_B };
    mocks.fogError = { code: "XX000" };
    expect(await getFogForViewer(gmWorld(LOBOS), MAP)).toEqual({
      fog: null,
      editable: null,
      reason: "view-as",
      failed: true,
    });
  });

  test("si la participación simulada no se encuentra: fog null, sin editable", async () => {
    mocks.viewAs = { id: PART_B, label: "Lyra · B" };
    mocks.participation = null;
    mocks.fogRows = [fogRow(PT_A, "2026-12-01T00:00:00Z")];
    expect(await getFogForViewer(gmWorld(LOBOS), MAP)).toEqual({
      fog: null,
      editable: null,
      reason: "view-as",
    });
  });
});

describe("getFogForViewer: jugador", () => {
  test("con participación activa: la fila de esa partida, aunque haya otra más reciente", async () => {
    mocks.fogRows = [fogRow(PT_A, "2026-01-01T00:00:00Z"), fogRow(PT_B, "2026-05-01T00:00:00Z")];
    const result = await getFogForViewer(playerWorld(PART_A), MAP);
    expect(result.fog).toMatchObject({ playthroughId: PT_A, mode: "player" });
    expect(result.editable).toBeNull();
    expect(result.reason).toBeNull();
  });

  test("con participación activa sin niebla en su partida: fog null (no la de otra)", async () => {
    mocks.fogRows = [fogRow(PT_B, "2026-05-01T00:00:00Z")];
    expect((await getFogForViewer(playerWorld(PART_A), MAP)).fog).toBeNull();
  });

  test("sin activa y una sola fila: esa", async () => {
    mocks.fogRows = [fogRow(PT_B, "2026-05-01T00:00:00Z")];
    expect((await getFogForViewer(playerWorld(null), MAP)).fog).toMatchObject({
      playthroughId: PT_B,
    });
  });

  test("sin activa y dos filas: la más reciente", async () => {
    mocks.fogRows = [fogRow(PT_A, "2026-01-01T00:00:00Z"), fogRow(PT_B, "2026-05-01T00:00:00Z")];
    expect((await getFogForViewer(playerWorld(null), MAP)).fog).toMatchObject({
      playthroughId: PT_B,
    });
  });

  test("sin filas: fog null", async () => {
    expect(await getFogForViewer(playerWorld(null), MAP)).toEqual({
      fog: null,
      editable: null,
      reason: null,
    });
  });

  test("una participación activa que ya no está entre las mías cuenta como sin activa", async () => {
    mocks.fogRows = [fogRow(PT_A, "2026-01-01T00:00:00Z")];
    expect((await getFogForViewer(playerWorld(ID(99)), MAP)).fog).toMatchObject({
      playthroughId: PT_A,
    });
  });

  test("un error de la base da una forma estable con failed", async () => {
    mocks.fogError = { code: "XX000" };
    expect(await getFogForViewer(playerWorld(null), MAP)).toEqual({
      fog: null,
      editable: null,
      reason: null,
      failed: true,
    });
  });

  test("la cookie de «Ver como…» no cuenta para un jugador: no se consulta y sale su fila", async () => {
    mocks.viewAs = { id: PART_B, label: "Lyra · B" };
    mocks.participation = { playthrough_id: PT_B };
    mocks.fogRows = [fogRow(PT_A, "2026-01-01T00:00:00Z"), fogRow(PT_B, "2026-05-01T00:00:00Z")];
    const result = await getFogForViewer(playerWorld(PART_A), MAP);
    expect(result.fog).toMatchObject({ playthroughId: PT_A, mode: "player" });
    expect(result.editable).toBeNull();
    expect(result.reason).toBeNull();
    expect(mocks.calls.some((c) => c[0] === "participations")).toBe(false);
  });
});
