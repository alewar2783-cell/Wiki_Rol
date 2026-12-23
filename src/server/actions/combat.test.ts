import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { esCombat } from "@/i18n/combat";
import { defaultEffectRecipe } from "@/lib/sheets/effects-recipe";
import { ROLLEANDOU_DEFAULT_MAP } from "@/lib/combat/stat-map";
import { EXAMPLE_ABILITIES } from "@/lib/combat/examples";
import { addExampleAbilities, loadCombatant, setCombatSettings } from "./combat";

const mocks = vi.hoisted(() => ({
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  rpc: vi.fn(),
  getSheet: vi.fn(),
  getSheetLockedVariables: vi.fn(),
  getSheetEffects: vi.fn(),
  getSheetInventory: vi.fn(),
  getSheetAbilities: vi.fn(),
  getCatalogAbilities: vi.fn(),
  getWorldCombatSettings: vi.fn(),
}));

vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/queries/sheets", () => ({
  getSheet: mocks.getSheet,
  getSheetLockedVariables: mocks.getSheetLockedVariables,
}));
vi.mock("@/server/queries/effects", () => ({ getSheetEffects: mocks.getSheetEffects }));
vi.mock("@/server/queries/inventory", () => ({ getSheetInventory: mocks.getSheetInventory }));
vi.mock("@/server/queries/abilities", () => ({
  getSheetAbilities: mocks.getSheetAbilities,
  getCatalogAbilities: mocks.getCatalogAbilities,
}));
vi.mock("@/server/queries/combat", () => ({
  getWorldCombatSettings: mocks.getWorldCombatSettings,
}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ rpc: mocks.rpc }),
}));

const worldSlug = "eldoria";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockResolvedValue({ id: "w1", myRole: "gm" });
  mocks.rpc.mockResolvedValue({ data: null, error: null });
  mocks.getSheetLockedVariables.mockResolvedValue([]);
  mocks.getSheetEffects.mockResolvedValue(null);
  mocks.getSheetInventory.mockResolvedValue(null);
  mocks.getSheetAbilities.mockResolvedValue(null);
  mocks.getCatalogAbilities.mockResolvedValue([]);
  mocks.getWorldCombatSettings.mockResolvedValue({
    system: "rolleandou",
    statMap: ROLLEANDOU_DEFAULT_MAP,
  });
});

describe("setCombatSettings", () => {
  test.each([
    ["un sistema desconocido", { worldSlug, system: "dnd", statMap: {} }],
    ["una clave desconocida", { worldSlug, system: "rolleandou", statMap: { suerte: "x" } }],
    ["un valor con mayúsculas", { worldSlug, system: "rolleandou", statMap: { v: "Velocidad!" } }],
  ])("%s se rechaza sin llamar a la base", async (_name, raw) => {
    const result = await setCombatSettings(raw as never);
    expect(result).toEqual({ ok: false, error: es.sheets.errors.invalid });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("una entrada válida llama a la función con el id del mundo", async () => {
    const result = await setCombatSettings({
      worldSlug,
      system: "rolleandou",
      statMap: { v: "rapidez" },
    });
    expect(result).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("set_world_combat_settings", {
      p_world_id: "w1",
      p_system: "rolleandou",
      p_stat_map: { v: "rapidez" },
    });
  });

  test("una clave vacía o en blanco se quita antes de llamar a la base", async () => {
    const result = await setCombatSettings({
      worldSlug,
      system: "rolleandou",
      statMap: { v: "", f: "  ", dmg: "golpe" },
    });
    expect(result).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("set_world_combat_settings", {
      p_world_id: "w1",
      p_system: "rolleandou",
      p_stat_map: { dmg: "golpe" },
    });
  });

  test("todo vacío guarda {} (los campos de fábrica)", async () => {
    await setCombatSettings({ worldSlug, system: "rolleandou", statMap: { v: "", hp: "" } });
    expect(mocks.rpc).toHaveBeenCalledWith("set_world_combat_settings", {
      p_world_id: "w1",
      p_system: "rolleandou",
      p_stat_map: {},
    });
  });

  test("un 42501 se traduce a un error", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    const result = await setCombatSettings({ worldSlug, system: "none", statMap: {} });
    expect(result.ok).toBe(false);
  });
});

describe("loadCombatant", () => {
  const sheetId = "6f1c1e7a-3b0e-4d8e-9a53-1b2c3d4e5f60";
  const diceField = (key: string, notation: string) => ({
    id: key,
    moduleId: "m",
    key,
    label: key,
    kind: "dice",
    config: {},
    value: { notation },
    formula: null,
    origin: "template",
    isHidden: false,
    position: key,
  });
  const sheet = (worldId: string) => ({
    id: sheetId,
    worldId,
    mini: null,
    character: { name: "Brisa" },
    fields: [diceField("velocidad", "1d20"), diceField("dano", "1d8")],
  });

  test("un jugador recibe un error y no se lee ninguna ficha", async () => {
    mocks.getWorldContext.mockResolvedValue({ id: "w1", myRole: "player" });
    const result = await loadCombatant({ worldSlug, sheetId });
    expect(result).toEqual({ ok: false, error: esCombat.errors.onlyGm });
    expect(mocks.getSheet).not.toHaveBeenCalled();
  });

  test("con el sistema en «none» es un error y no se lee ninguna ficha", async () => {
    mocks.getWorldCombatSettings.mockResolvedValue({
      system: "none",
      statMap: ROLLEANDOU_DEFAULT_MAP,
    });
    const result = await loadCombatant({ worldSlug, sheetId });
    expect(result).toEqual({ ok: false, error: esCombat.errors.notEnabled });
    expect(mocks.getSheet).not.toHaveBeenCalled();
  });

  test("una ficha de otro mundo es un error", async () => {
    mocks.getSheet.mockResolvedValue(sheet("otro-mundo"));
    const result = await loadCombatant({ worldSlug, sheetId });
    expect(result).toEqual({ ok: false, error: esCombat.errors.noSheet });
  });

  test("una ficha que no existe es un error", async () => {
    mocks.getSheet.mockResolvedValue(null);
    const result = await loadCombatant({ worldSlug, sheetId });
    expect(result).toEqual({ ok: false, error: esCombat.errors.noSheet });
  });

  test("un id que no es uuid se rechaza", async () => {
    const result = await loadCombatant({ worldSlug, sheetId: "no-es-uuid" });
    expect(result).toEqual({ ok: false, error: es.sheets.errors.invalid });
  });

  test("una ficha del mundo da el combatiente sin id ni bando, y no escribe en la base", async () => {
    mocks.getSheet.mockResolvedValue(sheet("w1"));
    const result = await loadCombatant({ worldSlug, sheetId });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.combatant).toMatchObject({ name: "Brisa", attacks: ["melee"] });
    expect(result.combatant.stats.v).toBe("1d20");
    expect(result.combatant).not.toHaveProperty("id");
    expect(result.combatant).not.toHaveProperty("side");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("solo cuentan los efectos de las habilidades activas (las pasivas apagadas no)", async () => {
    const line = (id: string, value: number, active: boolean) => ({
      id: null,
      sourceKind: "ability",
      sourceId: id,
      sourceName: id,
      target: "velocidad",
      step: "sumar",
      value,
      hidden: false,
      active,
    });
    mocks.getSheet.mockResolvedValue(sheet("w1"));
    mocks.getSheetEffects.mockResolvedValue({
      recipe: defaultEffectRecipe(),
      ownRecipe: false,
      // El servidor dice lo contrario de lo que dicen las habilidades: manda lo vivo
      lines: [line("a1", 2, false), line("a2", 5, true)],
      temps: [],
    });
    mocks.getSheetAbilities.mockResolvedValue({
      abilities: [
        { id: "a1", isActive: true },
        { id: "a2", isActive: false },
        // un resumen (sin isActive) se descarta
        { id: "a3", name: "Resumen" },
      ],
    });
    const result = await loadCombatant({ worldSlug, sheetId });
    expect(result.ok && result.combatant.stats.v).toBe("1d20 + 2");
  });
});

describe("loadCombatant: habilidades", () => {
  const sheetId = "6f1c1e7a-3b0e-4d8e-9a53-1b2c3d4e5f60";
  const buff = {
    type: "buff",
    target: "self",
    concentration: null,
    modifiers: [{ stat: "v", op: "percent", value: "25", appliesTo: "roll", turns: 2 }],
  };
  const full = (over: Record<string, unknown>) => ({
    id: "a1",
    name: "Batido",
    isActive: false,
    combat: buff,
    costs: [],
    usesMax: null,
    usesCurrent: 0,
    ...over,
  });
  const load = () => {
    mocks.getSheet.mockResolvedValue({
      id: sheetId,
      worldId: "w1",
      mini: null,
      character: { name: "Brisa" },
      fields: [],
    });
    return loadCombatant({ worldSlug, sheetId });
  };

  test("trae las habilidades con combat, el maná como costo y los usos que quedan", async () => {
    mocks.getSheetAbilities.mockResolvedValue({
      abilities: [
        full({
          costs: [
            { kind: "resource", key: "mana", amount: 15 },
            { kind: "item", itemId: "i1", amount: 1 },
          ],
          usesMax: 3,
          usesCurrent: 2,
        }),
        full({ id: "a2", name: "Sin combate", combat: null }),
        full({ id: "a3", name: "Rota", combat: { type: "x" } }),
        // el resumen de un compañero no trae ni costos ni combat
        { id: "a4", name: "Resumen" },
      ],
    });
    const result = await load();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.combatant.abilities).toEqual([
      { id: "a1", name: "Batido", manaCost: 15, usesLeft: 2, enabled: true, combat: buff },
    ]);
    expect(result.warnings).toEqual([
      esCombat.warnings.otherCosts("Batido"),
      esCombat.warnings.invalidCombat("Rota"),
    ]);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("sin usos limitados, los usos son null aunque la base guarde un número", async () => {
    mocks.getSheetAbilities.mockResolvedValue({
      abilities: [full({ usesMax: null, usesCurrent: 5 })],
    });
    const result = await load();
    expect(result.ok && result.combatant.abilities[0]?.usesLeft).toBeNull();
  });

  test("usa la clave de maná del mapa del mundo", async () => {
    mocks.getWorldCombatSettings.mockResolvedValue({
      system: "rolleandou",
      statMap: { ...ROLLEANDOU_DEFAULT_MAP, mana: "energia" },
    });
    mocks.getSheetAbilities.mockResolvedValue({
      abilities: [full({ costs: [{ kind: "resource", key: "energia", amount: 4 }] })],
    });
    const result = await load();
    expect(result.ok && result.warnings).toEqual([]);
    expect(result.ok && result.combatant.abilities[0]?.manaCost).toBe(4);
  });
});

describe("addExampleAbilities", () => {
  const rpcCalls = () => mocks.rpc.mock.calls.map((call) => call[0] as string);

  beforeEach(() => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data: name === "create_world_ability" ? `id-${mocks.rpc.mock.calls.length}` : null,
      error: null,
    }));
  });

  test("crea las dos con su costo y su combat, y cuenta lo agregado", async () => {
    const result = await addExampleAbilities({ worldSlug });
    expect(result).toEqual({ ok: true, added: 2 });
    expect(rpcCalls()).toEqual([
      "create_world_ability",
      "update_world_ability",
      "set_world_ability_combat",
      "create_world_ability",
      "update_world_ability",
      "set_world_ability_combat",
    ]);
    const update = mocks.rpc.mock.calls.filter((call) => call[0] === "update_world_ability");
    expect(update[0]?.[1].p_patch.costs).toEqual([{ kind: "resource", key: "mana", amount: 15 }]);
    expect(update[1]?.[1].p_patch.costs).toEqual([]);
    const saved = mocks.rpc.mock.calls.filter((call) => call[0] === "set_world_ability_combat");
    expect(saved.map((call) => call[1].p_combat)).toEqual(EXAMPLE_ABILITIES.map((e) => e.combat));
  });

  test("el costo usa la clave de maná del mapa", async () => {
    mocks.getWorldCombatSettings.mockResolvedValue({
      system: "rolleandou",
      statMap: { ...ROLLEANDOU_DEFAULT_MAP, mana: "energia" },
    });
    await addExampleAbilities({ worldSlug });
    const update = mocks.rpc.mock.calls.find((call) => call[0] === "update_world_ability");
    expect(update?.[1].p_patch.costs[0].key).toBe("energia");
  });

  test("salta los nombres que ya existen, sin mayúsculas", async () => {
    mocks.getCatalogAbilities.mockResolvedValue([
      { id: "i", name: "batido DE velocidad", combat: EXAMPLE_ABILITIES[0]?.combat, costs: [] },
    ]);
    const result = await addExampleAbilities({ worldSlug });
    expect(result).toEqual({ ok: true, added: 1 });
    expect(mocks.rpc.mock.calls.filter((call) => call[0] === "create_world_ability")).toHaveLength(
      1,
    );
  });

  test("una segunda llamada, con todo ya creado, agrega 0 y no escribe", async () => {
    mocks.getCatalogAbilities.mockResolvedValue(
      EXAMPLE_ABILITIES.map((e) => ({ id: "i", name: e.name, combat: e.combat, costs: [] })),
    );
    expect(await addExampleAbilities({ worldSlug })).toEqual({ ok: true, added: 0 });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("una existente sin combat se completa (costo solo si no tiene) y cuenta", async () => {
    mocks.getCatalogAbilities.mockResolvedValue([
      { id: "x1", name: "Batido de velocidad", combat: null, costs: [] },
      { id: "x2", name: "Disparo certero", combat: EXAMPLE_ABILITIES[1]?.combat, costs: [] },
    ]);
    expect(await addExampleAbilities({ worldSlug })).toEqual({ ok: true, added: 1 });
    expect(rpcCalls()).toEqual(["update_world_ability", "set_world_ability_combat"]);
    const [update, saved] = mocks.rpc.mock.calls;
    expect(update?.[1]).toEqual({
      p_id: "x1",
      p_patch: { costs: [{ kind: "resource", key: "mana", amount: 15 }] },
    });
    expect(saved?.[1].p_id).toBe("x1");
  });

  test("una existente sin combat pero con costo no recibe otro costo ni descripción", async () => {
    mocks.getCatalogAbilities.mockResolvedValue([
      {
        id: "x1",
        name: "Batido de velocidad",
        combat: null,
        costs: [{ kind: "resource", key: "mana", amount: 9 }],
      },
      { id: "x2", name: "Disparo certero", combat: EXAMPLE_ABILITIES[1]?.combat, costs: [] },
    ]);
    await addExampleAbilities({ worldSlug });
    expect(rpcCalls()).toEqual(["set_world_ability_combat"]);
  });

  test("si falla tras crear, un segundo intento la repara", async () => {
    mocks.rpc.mockImplementation(async (name: string) =>
      name === "update_world_ability"
        ? { data: null, error: { code: "XX000" } }
        : { data: name === "create_world_ability" ? "n1" : null, error: null },
    );
    expect((await addExampleAbilities({ worldSlug })).ok).toBe(false);
    // Lo que quedó en el catálogo: creada, sin costo ni combat
    mocks.rpc.mockClear();
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    mocks.getCatalogAbilities.mockResolvedValue([
      { id: "n1", name: "Batido de velocidad", combat: null, costs: [] },
      { id: "n2", name: "Disparo certero", combat: null, costs: [] },
    ]);
    expect(await addExampleAbilities({ worldSlug })).toEqual({ ok: true, added: 2 });
    expect(rpcCalls().filter((n) => n === "create_world_ability")).toEqual([]);
    expect(rpcCalls().filter((n) => n === "set_world_ability_combat")).toHaveLength(2);
  });

  test("un jugador no puede", async () => {
    mocks.getWorldContext.mockResolvedValue({ id: "w1", myRole: "player" });
    expect(await addExampleAbilities({ worldSlug })).toEqual({
      ok: false,
      error: esCombat.errors.onlyGm,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("en «Ver como…» no escribe", async () => {
    mocks.getViewAs.mockResolvedValue({ participationId: "p" });
    expect(await addExampleAbilities({ worldSlug })).toEqual({
      ok: false,
      error: es.dice.errors.viewAs,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("sin sistema Rolleandou no hace nada", async () => {
    mocks.getWorldCombatSettings.mockResolvedValue({
      system: "none",
      statMap: ROLLEANDOU_DEFAULT_MAP,
    });
    expect(await addExampleAbilities({ worldSlug })).toEqual({
      ok: false,
      error: esCombat.errors.notEnabled,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("una entrada inválida se rechaza", async () => {
    expect(await addExampleAbilities({ worldSlug: "" })).toEqual({
      ok: false,
      error: es.sheets.errors.invalid,
    });
  });

  test.each(["create_world_ability", "update_world_ability", "set_world_ability_combat"])(
    "si falla %s devuelve un error",
    async (failing) => {
      mocks.rpc.mockImplementation(async (name: string) =>
        name === failing
          ? { data: null, error: { code: "XX000" } }
          : { data: name === "create_world_ability" ? "id" : null, error: null },
      );
      expect(await addExampleAbilities({ worldSlug })).toEqual({
        ok: false,
        error: es.sheets.errors.generic,
      });
    },
  );
});
