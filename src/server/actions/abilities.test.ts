import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import {
  addAbilityCategory,
  createAbility,
  deleteAbility,
  ensureAbilityPage,
  restoreAbility,
  setAbilityHidden,
  undoAbilityUse,
  updateAbility,
  activateAbility,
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

describe("usar y deshacer", () => {
  test("un uso que se pudo devuelve el mensaje", async () => {
    mocks.rpc.mockResolvedValue({ data: { status: "used", message: "Usaste Bola." }, error: null });
    expect(await activateAbility({ worldSlug, id, maxes: { mana: 100 } })).toEqual({
      ok: true,
      message: "Usaste Bola.",
    });
    expect(mocks.rpc).toHaveBeenCalledWith("use_sheet_ability", {
      p_id: id,
      p_confirm: false,
      p_maxes: { mana: 100 },
    });
  });

  test("«confirm» de la base pide confirmar, sin ser un error", async () => {
    mocks.rpc.mockResolvedValue({
      data: { status: "confirm", message: "Quedaría en −2/100." },
      error: null,
    });
    expect(await activateAbility({ worldSlug, id, maxes: {} })).toEqual({
      ok: false,
      confirm: true,
      message: "Quedaría en −2/100.",
    });
  });

  test("confirmar lo manda a la base", async () => {
    mocks.rpc.mockResolvedValue({ data: { status: "used", message: "ok" }, error: null });
    await activateAbility({ worldSlug, id, maxes: {}, confirm: true });
    expect(mocks.rpc).toHaveBeenCalledWith("use_sheet_ability", {
      p_id: id,
      p_confirm: true,
      p_maxes: {},
    });
  });

  test("un costo que no alcanza muestra su pista", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: "P0001", hint: "Faltan 2 de Maná." },
    });
    expect(await activateAbility({ worldSlug, id, maxes: {} })).toEqual({
      ok: false,
      error: "Faltan 2 de Maná.",
    });
  });

  test.each([
    ["un máximo negativo", () => activateAbility({ worldSlug, id, maxes: { mana: -1 } })],
    ["una clave con mayúsculas", () => activateAbility({ worldSlug, id, maxes: { Mana: 1 } })],
    ["un id que no es UUID", () => activateAbility({ worldSlug, id: "x", maxes: {} })],
    ["deshacer con una ficha que no es UUID", () => undoAbilityUse({ worldSlug, sheetId: "x" })],
  ])("%s se rechaza sin llamar a la base", async (_name, call) => {
    expect(await call()).toEqual({ ok: false, error: es.sheets.errors.invalid });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("deshacer devuelve el mensaje", async () => {
    mocks.rpc.mockResolvedValue({ data: { message: "Se deshizo el uso de Bola." }, error: null });
    expect(await undoAbilityUse({ worldSlug, sheetId })).toEqual({
      ok: true,
      message: "Se deshizo el uso de Bola.",
    });
  });
});
