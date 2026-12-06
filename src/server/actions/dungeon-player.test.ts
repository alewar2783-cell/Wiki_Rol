import { beforeEach, describe, expect, test, vi } from "vitest";
import { fetchPlayerDungeon } from "./dungeon-player";

const mocks = vi.hoisted(() => ({
  getWorldContext: vi.fn(),
  getPlayerDungeon: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/queries/dungeon-player", () => ({ getPlayerDungeon: mocks.getPlayerDungeon }));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const DUNGEON = ID(2);
const FLOOR = ID(3);
const world = { id: ID(1), slug: "eldoria", myRole: "player" };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getWorldContext.mockResolvedValue(world);
  mocks.getPlayerDungeon.mockResolvedValue({ status: "none" });
});

describe("fetchPlayerDungeon", () => {
  test("resuelve el mundo en el servidor y devuelve lo que lea la consulta", async () => {
    const data = { dungeon: { id: DUNGEON } };
    mocks.getPlayerDungeon.mockResolvedValue({ status: "ok", data });
    expect(
      await fetchPlayerDungeon({ worldSlug: "eldoria", dungeonId: DUNGEON, floorId: FLOOR }),
    ).toEqual({ status: "ok", data });
    expect(mocks.getWorldContext).toHaveBeenCalledWith("eldoria");
    expect(mocks.getPlayerDungeon).toHaveBeenCalledWith(world, DUNGEON, FLOOR);
  });

  test("sin piso pedido: pasa null", async () => {
    await fetchPlayerDungeon({ worldSlug: "eldoria", dungeonId: DUNGEON });
    expect(mocks.getPlayerDungeon).toHaveBeenCalledWith(world, DUNGEON, null);
  });

  test("«none» llega tal cual (el GM volvió a ocultar todo)", async () => {
    expect(await fetchPlayerDungeon({ worldSlug: "eldoria", dungeonId: DUNGEON })).toEqual({
      status: "none",
    });
  });

  test("una partida que viaja en la entrada se ignora: nunca llega a la consulta", async () => {
    await fetchPlayerDungeon({
      worldSlug: "eldoria",
      dungeonId: DUNGEON,
      playthroughId: ID(99),
    } as never);
    expect(mocks.getPlayerDungeon).toHaveBeenCalledWith(world, DUNGEON, null);
    expect(JSON.stringify(mocks.getPlayerDungeon.mock.calls)).not.toContain(ID(99));
  });

  test.each([
    { worldSlug: "", dungeonId: DUNGEON },
    { worldSlug: "eldoria", dungeonId: "no-es-un-id" },
    { worldSlug: "eldoria", dungeonId: DUNGEON, floorId: "no-es-un-id" },
    { worldSlug: 5, dungeonId: DUNGEON },
    null,
  ])("una entrada inválida (%j) es failed y no toca nada", async (request) => {
    expect(await fetchPlayerDungeon(request as never)).toEqual({ status: "failed" });
    expect(mocks.getWorldContext).not.toHaveBeenCalled();
  });

  test("un mundo que no se resuelve es failed", async () => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect(await fetchPlayerDungeon({ worldSlug: "eldoria", dungeonId: DUNGEON })).toEqual({
      status: "failed",
    });
    expect(mocks.getPlayerDungeon).not.toHaveBeenCalled();
  });

  test("una excepción es failed, nunca se propaga", async () => {
    mocks.getPlayerDungeon.mockRejectedValue(new Error("red caída"));
    expect(await fetchPlayerDungeon({ worldSlug: "eldoria", dungeonId: DUNGEON })).toEqual({
      status: "failed",
    });
  });
});
