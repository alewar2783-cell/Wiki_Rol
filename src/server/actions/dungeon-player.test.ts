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
const OTHER_FLOOR = ID(4);
const world = { id: ID(1), slug: "eldoria", myRole: "player" };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getWorldContext.mockResolvedValue(world);
  mocks.getPlayerDungeon.mockResolvedValue({ status: "none" });
});

describe("fetchPlayerDungeon", () => {
  test("lee primero null, después el piso pedido y devuelve partyFloorId", async () => {
    const firstData = { dungeon: { id: DUNGEON }, floorId: OTHER_FLOOR, partyRoomId: null };
    const data = { dungeon: { id: DUNGEON }, floorId: FLOOR, partyRoomId: null };
    mocks.getPlayerDungeon
      .mockResolvedValueOnce({ status: "ok", data: firstData })
      .mockResolvedValueOnce({ status: "ok", data });
    expect(
      await fetchPlayerDungeon({ worldSlug: "eldoria", dungeonId: DUNGEON, floorId: FLOOR }),
    ).toEqual({ status: "ok", data, partyFloorId: null });
    expect(mocks.getWorldContext).toHaveBeenCalledWith("eldoria");
    expect(mocks.getPlayerDungeon).toHaveBeenNthCalledWith(1, world, DUNGEON, null);
    expect(mocks.getPlayerDungeon).toHaveBeenNthCalledWith(2, world, DUNGEON, FLOOR);
  });

  test("si el grupo cambió de piso salta al piso del grupo sin segunda lectura", async () => {
    const partyData = { dungeon: { id: DUNGEON }, floorId: OTHER_FLOOR, partyRoomId: ID(5) };
    mocks.getPlayerDungeon.mockResolvedValueOnce({ status: "ok", data: partyData });
    expect(
      await fetchPlayerDungeon({
        worldSlug: "eldoria",
        dungeonId: DUNGEON,
        floorId: FLOOR,
        lastPartyFloorId: FLOOR,
      }),
    ).toEqual({ status: "ok", data: partyData, partyFloorId: OTHER_FLOOR });
    expect(mocks.getPlayerDungeon).toHaveBeenCalledTimes(1);
    expect(mocks.getPlayerDungeon).toHaveBeenCalledWith(world, DUNGEON, null);
  });

  test("si el grupo no cambió de piso sigue mostrando el piso pedido", async () => {
    const partyData = { dungeon: { id: DUNGEON }, floorId: OTHER_FLOOR, partyRoomId: ID(5) };
    const floorData = { dungeon: { id: DUNGEON }, floorId: FLOOR, partyRoomId: null };
    mocks.getPlayerDungeon
      .mockResolvedValueOnce({ status: "ok", data: partyData })
      .mockResolvedValueOnce({ status: "ok", data: floorData });
    expect(
      await fetchPlayerDungeon({
        worldSlug: "eldoria",
        dungeonId: DUNGEON,
        floorId: FLOOR,
        lastPartyFloorId: OTHER_FLOOR,
      }),
    ).toEqual({ status: "ok", data: floorData, partyFloorId: OTHER_FLOOR });
    expect(mocks.getPlayerDungeon).toHaveBeenNthCalledWith(1, world, DUNGEON, null);
    expect(mocks.getPlayerDungeon).toHaveBeenNthCalledWith(2, world, DUNGEON, FLOOR);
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
