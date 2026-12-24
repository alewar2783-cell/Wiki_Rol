import { beforeEach, describe, expect, test, vi } from "vitest";
import { esCombat } from "@/i18n/combat";
import { getCatalogCombatAbilities, getCombatRoster, getWorldCombatSettings } from "./combat";

const mocks = vi.hoisted(() => ({
  getWorldSheetList: vi.fn(),
  getPlaythroughMinis: vi.fn(),
  getWorldMinis: vi.fn(),
  getCatalogAbilities: vi.fn(),
  playthroughs: [] as { id: string; name: string }[],
  worldRead: { data: null, error: null } as { data: unknown; error: { message: string } | null },
}));

vi.mock("@/server/queries/sheets", () => ({ getWorldSheetList: mocks.getWorldSheetList }));
vi.mock("@/server/queries/abilities", () => ({
  getCatalogAbilities: mocks.getCatalogAbilities,
}));
vi.mock("@/server/queries/minis", () => ({
  getPlaythroughMinis: mocks.getPlaythroughMinis,
  getWorldMinis: mocks.getWorldMinis,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => mocks.worldRead,
          order: async () => ({ data: mocks.playthroughs, error: null }),
        }),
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
      { sheetId: "mod1", name: "Esqueleto", kind: "model", group: esCombat.roster.models },
    ]);
  });

  test("no pide minis de una partida vacía inexistente", async () => {
    await getCombatRoster("w1");
    expect(mocks.getPlaythroughMinis).toHaveBeenCalledTimes(2);
    expect(mocks.getPlaythroughMinis).not.toHaveBeenCalledWith("");
  });
});

describe("getWorldCombatSettings", () => {
  test("un error de lectura se lanza: no devuelve los valores de fábrica", async () => {
    mocks.worldRead = { data: null, error: { message: "boom" } };
    await expect(getWorldCombatSettings("w1")).rejects.toThrow("boom");
  });

  test("lee el sistema y mezcla lo guardado sobre el mapa de fábrica", async () => {
    mocks.worldRead = {
      data: { combat_system: "rolleandou", combat_stat_map: { v: "rapidez" } },
      error: null,
    };
    const settings = await getWorldCombatSettings("w1");
    expect(settings.system).toBe("rolleandou");
    expect(settings.statMap.v).toBe("rapidez");
    expect(settings.statMap.f).toBe("fuerza");
  });
});

describe("getCatalogCombatAbilities", () => {
  const buff = {
    type: "buff",
    target: "ally",
    concentration: null,
    modifiers: [{ stat: "v", op: "percent", value: "25", appliesTo: "roll", turns: 2 }],
  };

  test("solo trae las de combat válido, con el maná del mapa y todos sus usos", async () => {
    mocks.worldRead = {
      data: { combat_system: "rolleandou", combat_stat_map: { mana: "energia" } },
      error: null,
    };
    mocks.getCatalogAbilities.mockResolvedValue([
      {
        id: "a1",
        name: "Batido",
        combat: buff,
        costs: [{ kind: "resource", key: "energia", amount: 15 }],
        usesMax: 2,
      },
      { id: "a2", name: "Sin combate", combat: null, costs: [], usesMax: null },
      { id: "a3", name: "Rota", combat: { type: "x" }, costs: [], usesMax: null },
    ]);
    const result = await getCatalogCombatAbilities("w1");
    expect(result.abilities).toEqual([
      { id: "a1", name: "Batido", manaCost: 15, usesLeft: 2, enabled: true, combat: buff },
    ]);
    expect(result.warnings).toEqual([esCombat.warnings.invalidCombat("Rota")]);
  });
});
