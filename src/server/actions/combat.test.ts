import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { defaultEffectRecipe } from "@/lib/sheets/effects-recipe";
import { ROLLEANDOU_DEFAULT_MAP } from "@/lib/combat/stat-map";
import { loadCombatant, setCombatSettings } from "./combat";

const mocks = vi.hoisted(() => ({
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  rpc: vi.fn(),
  getSheet: vi.fn(),
  getSheetLockedVariables: vi.fn(),
  getSheetEffects: vi.fn(),
  getSheetInventory: vi.fn(),
  getSheetAbilities: vi.fn(),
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
vi.mock("@/server/queries/abilities", () => ({ getSheetAbilities: mocks.getSheetAbilities }));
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
    expect(result).toEqual({ ok: false, error: es.combat.errors.onlyGm });
    expect(mocks.getSheet).not.toHaveBeenCalled();
  });

  test("con el sistema en «none» es un error y no se lee ninguna ficha", async () => {
    mocks.getWorldCombatSettings.mockResolvedValue({
      system: "none",
      statMap: ROLLEANDOU_DEFAULT_MAP,
    });
    const result = await loadCombatant({ worldSlug, sheetId });
    expect(result).toEqual({ ok: false, error: es.combat.errors.notEnabled });
    expect(mocks.getSheet).not.toHaveBeenCalled();
  });

  test("una ficha de otro mundo es un error", async () => {
    mocks.getSheet.mockResolvedValue(sheet("otro-mundo"));
    const result = await loadCombatant({ worldSlug, sheetId });
    expect(result).toEqual({ ok: false, error: es.combat.errors.noSheet });
  });

  test("una ficha que no existe es un error", async () => {
    mocks.getSheet.mockResolvedValue(null);
    const result = await loadCombatant({ worldSlug, sheetId });
    expect(result).toEqual({ ok: false, error: es.combat.errors.noSheet });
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
