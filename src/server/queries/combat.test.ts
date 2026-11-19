import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { getCombatRoster } from "./combat";

const mocks = vi.hoisted(() => ({
  getWorldSheetList: vi.fn(),
  getPlaythroughMinis: vi.fn(),
  getWorldMinis: vi.fn(),
  playthroughs: [] as { id: string; name: string }[],
}));

vi.mock("@/server/queries/sheets", () => ({ getWorldSheetList: mocks.getWorldSheetList }));
vi.mock("@/server/queries/minis", () => ({
  getPlaythroughMinis: mocks.getPlaythroughMinis,
  getWorldMinis: mocks.getWorldMinis,
}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ order: async () => ({ data: mocks.playthroughs, error: null }) }),
      }),
    }),
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.playthroughs = [
    { id: "p1", name: "Partida A" },
    { id: "p2", name: "Partida B" },
  ];
  mocks.getWorldSheetList.mockResolvedValue([
    { sheetId: "c1", characterName: "Brisa", playthroughId: "p1", playthroughName: "Partida A" },
  ]);
  mocks.getPlaythroughMinis.mockImplementation(async (id: string) =>
    id === "p1"
      ? [{ id: "m1", name: "Lobo", dismissed: false }]
      : [
          { id: "m2", name: "Trasgo", dismissed: false },
          { id: "m3", name: "Despedido", dismissed: true },
        ],
  );
  mocks.getWorldMinis.mockResolvedValue([{ id: "mod1", name: "Esqueleto" }]);
});

describe("getCombatRoster", () => {
  test("incluye las partidas con personajes, las que solo tienen minis y los modelos", async () => {
    const roster = await getCombatRoster("w1");
    expect(roster).toEqual([
      { sheetId: "c1", name: "Brisa", kind: "character", group: "Partida A" },
      { sheetId: "m1", name: "Lobo", kind: "mini", group: "Partida A" },
      { sheetId: "m2", name: "Trasgo", kind: "mini", group: "Partida B" },
      { sheetId: "mod1", name: "Esqueleto", kind: "model", group: es.combat.roster.models },
    ]);
  });

  test("no pide minis de una partida vacía inexistente", async () => {
    await getCombatRoster("w1");
    expect(mocks.getPlaythroughMinis).toHaveBeenCalledTimes(2);
    expect(mocks.getPlaythroughMinis).not.toHaveBeenCalledWith("");
  });
});
