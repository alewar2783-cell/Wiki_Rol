import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { defaultEffectRecipe } from "@/lib/sheets/effects-recipe";
import {
  addTempEffect,
  advanceRound,
  removeTempEffect,
  restSheet,
  setEffectLineHidden,
  setEffectLines,
  setSheetRecipe,
  setWorldRecipe,
  updateTempEffect,
} from "./effects";

const mocks = vi.hoisted(() => ({
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ rpc: mocks.rpc }),
}));

const id = "11111111-1111-4111-8111-111111111111";
const sheetId = "22222222-2222-4222-8222-222222222222";
const worldSlug = "eldoria";
const line = { target: "fuerza", step: "sumar", value: 2 };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockResolvedValue({ id: "w", myRole: "player" });
  mocks.rpc.mockResolvedValue({ data: null, error: null });
});

describe("entradas", () => {
  const steps = (count: number) => ({
    steps: Array.from({ length: count }, (_, index) => ({
      key: `paso_${index}`,
      label: `Paso ${index}`,
      join: "sum" as const,
      formula: "@v + @x",
    })),
  });
  test.each([
    [
      "un valor de 1.000.001",
      () =>
        setEffectLines({
          worldSlug,
          sourceKind: "item",
          sourceId: id,
          lines: [{ ...line, value: 1_000_001 }],
        }),
    ],
    [
      "un origen desconocido",
      () => setEffectLines({ worldSlug, sourceKind: "mundo" as never, sourceId: id, lines: [] }),
    ],
    [
      "21 renglones",
      () =>
        setEffectLines({
          worldSlug,
          sourceKind: "item",
          sourceId: id,
          lines: Array.from({ length: 21 }, () => line),
        }),
    ],
    [
      "21 renglones «al usar» de una habilidad",
      () =>
        setEffectLines({
          worldSlug,
          sourceKind: "ability_use",
          sourceId: id,
          lines: Array.from({ length: 21 }, () => line),
        }),
    ],
    [
      "un objetivo con mayúsculas",
      () =>
        setEffectLines({
          worldSlug,
          sourceKind: "item",
          sourceId: id,
          lines: [{ ...line, target: "Fuerza" }],
        }),
    ],
    [
      "un renglón con un id que no es UUID",
      () => setEffectLineHidden({ worldSlug, lineId: "x", hidden: true }),
    ],
    [
      "una duración desconocida",
      () => addTempEffect({ worldSlug, sheetId, name: "Furia", durationKind: "siempre" as never }),
    ],
    [
      "unas rondas fuera de rango",
      () =>
        addTempEffect({
          worldSlug,
          sheetId,
          name: "Furia",
          durationKind: "rounds",
          rounds: 10_000,
        }),
    ],
    [
      "un nombre vacío",
      () => addTempEffect({ worldSlug, sheetId, name: "  ", durationKind: "rest" }),
    ],
    [
      "un cambio con claves de más",
      () => updateTempEffect({ worldSlug, id, patch: { x: 1 } as never }),
    ],
    ["una receta de 13 pasos", () => setWorldRecipe({ worldSlug, recipe: steps(13) })],
    [
      "una receta de 13 pasos en una ficha",
      () => setSheetRecipe({ worldSlug, sheetId, recipe: steps(13) }),
    ],
    [
      "una receta con una fórmula inválida",
      () =>
        setWorldRecipe({
          worldSlug,
          recipe: { steps: [{ key: "a", label: "A", join: "sum", formula: "@v +" }] },
        }),
    ],
  ])("rechaza %s sin llamar a la base", async (_name, call) => {
    const outcome = await call();
    expect(outcome.ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("el mensaje de una entrada inválida es el de efectos", async () => {
    expect(
      await setEffectLines({
        worldSlug,
        sourceKind: "item",
        sourceId: id,
        lines: [{ ...line, value: 1_000_001 }],
      }),
    ).toEqual({ ok: false, error: es.effects.errors.invalid });
  });
});

describe("Ver como", () => {
  test("responde el error de solo lectura", async () => {
    mocks.getViewAs.mockResolvedValue({ id: "p", label: "Lyra" });
    expect(await restSheet({ worldSlug, sheetId })).toEqual({
      ok: false,
      error: es.dice.errors.viewAs,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("llamadas a la base", () => {
  test.each([
    "ability_passive",
    "ability_use",
    "catalog_ability_passive",
    "catalog_ability_use",
  ] as const)("guarda los renglones del origen %s", async (sourceKind) => {
    expect(await setEffectLines({ worldSlug, sourceKind, sourceId: id, lines: [line] })).toEqual({
      ok: true,
    });
    expect(mocks.rpc).toHaveBeenCalledWith("set_effect_lines", {
      p_source_kind: sourceKind,
      p_source_id: id,
      p_lines: [line],
    });
  });

  test("guarda los renglones y manda lo oculto como lo dijo el GM", async () => {
    expect(
      await setEffectLines({
        worldSlug,
        sourceKind: "catalog",
        sourceId: id,
        lines: [{ ...line, hidden: true }],
      }),
    ).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("set_effect_lines", {
      p_source_kind: "catalog",
      p_source_id: id,
      p_lines: [{ ...line, hidden: true }],
    });
  });

  test("crea un temporal con sus rondas y renglones", async () => {
    await addTempEffect({
      worldSlug,
      sheetId,
      name: " Bendición ",
      durationKind: "rounds",
      rounds: 3,
      lines: [line],
    });
    expect(mocks.rpc).toHaveBeenCalledWith("add_temp_effect", {
      p_sheet_id: sheetId,
      p_name: "Bendición",
      p_duration_kind: "rounds",
      p_rounds: 3,
      p_lines: [line],
    });
  });

  test("pasar la ronda devuelve los efectos que vencieron y los usos recuperados", async () => {
    mocks.rpc.mockResolvedValue({
      data: { expired: ["Bendición"], recovered: 2, minisEnded: ["Lobo gris"] },
      error: null,
    });
    expect(await advanceRound({ worldSlug, sheetId })).toEqual({
      ok: true,
      expired: ["Bendición"],
      recovered: 2,
      minisEnded: ["Lobo gris"],
    });
  });

  test("descansar devuelve cuántos se apagaron y los usos recuperados", async () => {
    mocks.rpc.mockResolvedValue({
      data: { ended: 2, recovered: 3, minisEnded: ["Piedra"] },
      error: null,
    });
    expect(await restSheet({ worldSlug, sheetId })).toEqual({
      ok: true,
      ended: 2,
      recovered: 3,
      minisEnded: ["Piedra"],
    });
  });

  test("una respuesta rara cuenta como nada recuperado", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    expect(await restSheet({ worldSlug, sheetId })).toEqual({
      ok: true,
      ended: 0,
      recovered: 0,
      minisEnded: [],
    });
    expect(await advanceRound({ worldSlug, sheetId })).toEqual({
      ok: true,
      expired: [],
      recovered: 0,
      minisEnded: [],
    });
  });

  test("borrar un temporal y cambiar la receta de la ficha", async () => {
    expect(await removeTempEffect({ worldSlug, id })).toEqual({ ok: true });
    expect(await setSheetRecipe({ worldSlug, sheetId, recipe: null })).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenLastCalledWith("set_sheet_effect_recipe", {
      p_sheet_id: sheetId,
      p_recipe: null,
    });
    expect(await setWorldRecipe({ worldSlug, recipe: defaultEffectRecipe() })).toEqual({
      ok: true,
    });
    expect(mocks.rpc).toHaveBeenLastCalledWith("set_world_effect_recipe", {
      p_world_id: "w",
      p_recipe: defaultEffectRecipe(),
    });
  });
});

describe("errores de la base", () => {
  test("42501 se traduce a «solo tu propia ficha»", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await removeTempEffect({ worldSlug, id })).toEqual({
      ok: false,
      error: es.effects.errors.notYours,
    });
  });

  test("22023 muestra el mensaje de la base, y sin mensaje el genérico de inválido", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: "22023", message: "Ese tipo de efecto no existe en la receta" },
    });
    expect(await updateTempEffect({ worldSlug, id, patch: { isActive: true } })).toEqual({
      ok: false,
      error: "Ese tipo de efecto no existe en la receta",
    });
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "22023" } });
    expect(await updateTempEffect({ worldSlug, id, patch: { isActive: true } })).toEqual({
      ok: false,
      error: es.effects.errors.invalid,
    });
  });

  test("un P0001 con hint muestra el hint; cualquier otra cosa, el genérico", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: "P0001", hint: "No se puede ahora." },
    });
    expect(await restSheet({ worldSlug, sheetId })).toEqual({
      ok: false,
      error: "No se puede ahora.",
    });
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "XX000" } });
    expect(await restSheet({ worldSlug, sheetId })).toEqual({
      ok: false,
      error: es.effects.errors.generic,
    });
  });
});
