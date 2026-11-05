import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import {
  addAbilityCategory,
  createAbility,
  deleteAbility,
  ensureAbilityPage,
  restoreAbility,
  setAbilityHidden,
  updateAbility,
} from "./abilities";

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
const cost = { kind: "resource", key: "mana", amount: 1 } as const;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockResolvedValue({ id: "w", myRole: "player" });
  mocks.rpc.mockResolvedValue({ data: id, error: null });
});

describe("entradas", () => {
  test.each([
    ["seis costos", () => updateAbility({ worldSlug, id, patch: { costs: Array(6).fill(cost) } })],
    [
      "un costo de cantidad 0",
      () => updateAbility({ worldSlug, id, patch: { costs: [{ ...cost, amount: 0 }] } }),
    ],
    ["usos de 10.000", () => updateAbility({ worldSlug, id, patch: { usesMax: 10000 } })],
    ["una clave desconocida", () => updateAbility({ worldSlug, id, patch: { poder: 1 } as never })],
    ["un id que no es un UUID", () => deleteAbility({ worldSlug, id: "x" })],
    ["un nombre vacío", () => createAbility({ worldSlug, sheetId, name: "   " })],
    ["una categoría vacía", () => addAbilityCategory({ worldSlug, sheetId, category: " " })],
  ])("%s se rechaza sin llamar a la base", async (_name, call) => {
    const result = await call();
    expect(result).toEqual({ ok: false, error: es.sheets.errors.invalid });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("la base", () => {
  test("crear devuelve el id", async () => {
    expect(await createAbility({ worldSlug, sheetId, name: " Bola de fuego " })).toEqual({
      ok: true,
      id,
    });
    expect(mocks.rpc).toHaveBeenCalledWith("create_sheet_ability", {
      p_sheet_id: sheetId,
      p_name: "Bola de fuego",
    });
  });

  test("un 42501 se traduce a «no es tu ficha»", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await restoreAbility({ worldSlug, id })).toEqual({
      ok: false,
      error: es.sheets.errors.notYours,
    });
  });

  test("un P0001 muestra su hint", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: "P0001", hint: "Esa habilidad ya no está." },
    });
    expect(await setAbilityHidden({ worldSlug, id, hidden: true })).toEqual({
      ok: false,
      error: "Esa habilidad ya no está.",
    });
  });

  test("en «Ver como…» no se escribe", async () => {
    mocks.getViewAs.mockResolvedValue({ id: "p" });
    expect(await ensureAbilityPage({ worldSlug, id })).toEqual({
      ok: false,
      error: es.dice.errors.viewAs,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
