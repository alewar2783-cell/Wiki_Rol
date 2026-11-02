import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import {
  acceptSheetItem,
  convertSheetCurrency,
  createCatalogItem,
  createSheetItem,
  sendSheetItem,
  setSheetItemEquipped,
  takeCatalogItem,
  updateCatalogItem,
  updateSheetItem,
} from "./inventory";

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

const itemId = "11111111-1111-4111-8111-111111111111";
const sheetId = "22222222-2222-4222-8222-222222222222";
const worldSlug = "eldoria";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockResolvedValue({ id: "w", myRole: "player" });
  mocks.rpc.mockResolvedValue({ data: itemId, error: null });
});

describe("entradas", () => {
  test.each([
    [
      "una cantidad negativa",
      () => updateSheetItem({ worldSlug, itemId, patch: { quantity: -1 } }),
    ],
    [
      "una clave desconocida",
      () => updateSheetItem({ worldSlug, itemId, patch: { hola: 1 } as never }),
    ],
    [
      "un id que no es un UUID",
      () => setSheetItemEquipped({ worldSlug, itemId: "x", equipped: true }),
    ],
    ["un nombre vacío", () => createSheetItem({ worldSlug, sheetId, name: "   " })],
    [
      "un espacio con otra forma",
      () => updateCatalogItem({ worldSlug, itemId, patch: { slot_key: "No Vale" } }),
    ],
    ["dar cero", () => sendSheetItem({ worldSlug, itemId, toSheetId: sheetId, quantity: 0 })],
    [
      "convertir un decimal",
      () => convertSheetCurrency({ worldSlug, sheetId, from: "cobre", to: "plata", amount: 1.5 }),
    ],
    ["tomar de más", () => takeCatalogItem({ worldSlug, sheetId, itemId, quantity: 1_000_001 })],
  ])("rechaza %s sin llamar a la base", async (_name, call) => {
    expect(await call()).toEqual({ ok: false, error: es.sheets.errors.invalid });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("Ver como", () => {
  test("responde el error de solo lectura", async () => {
    mocks.getViewAs.mockResolvedValue({ id: "p", label: "Lyra" });
    const outcome = await setSheetItemEquipped({ worldSlug, itemId, equipped: true });
    expect(outcome).toEqual({ ok: false, error: es.dice.errors.viewAs });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("errores de la base", () => {
  test("muestra el hint de un error P0001: slot_full dice qué espacio está lleno", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: "P0001", message: "slot_full", hint: "Lentes está lleno (1/1)." },
    });
    const outcome = await setSheetItemEquipped({ worldSlug, itemId, equipped: true });
    expect(outcome).toEqual({ ok: false, error: "Lentes está lleno (1/1)." });
  });

  test("42501 se muestra como notYours; 22023 como invalid", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "x" } });
    expect(await acceptSheetItem({ worldSlug, itemId })).toEqual({
      ok: false,
      error: es.sheets.errors.notYours,
    });
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "x" } });
    expect(await acceptSheetItem({ worldSlug, itemId })).toEqual({
      ok: false,
      error: es.sheets.errors.invalid,
    });
  });

  test("una mala respuesta sin hint da el error general", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "interno" } });
    expect(await acceptSheetItem({ worldSlug, itemId })).toEqual({
      ok: false,
      error: es.sheets.errors.generic,
    });
  });
});

describe("lo que sale bien", () => {
  test("crear devuelve el id, con el nombre sin espacios de más", async () => {
    expect(await createSheetItem({ worldSlug, sheetId, name: "  Anillo " })).toEqual({
      ok: true,
      id: itemId,
    });
    expect(mocks.rpc).toHaveBeenCalledWith("create_sheet_item", {
      p_sheet_id: sheetId,
      p_name: "Anillo",
    });
  });

  test("el catálogo pasa el mundo del contexto, no uno que venga de afuera", async () => {
    await createCatalogItem({ worldSlug, name: "Poción" });
    expect(mocks.rpc).toHaveBeenCalledWith("create_catalog_item", {
      p_world_id: "w",
      p_name: "Poción",
    });
  });

  test("el parche llega como está", async () => {
    const patch = { quantity: 3, uses: null, slot_key: "esp_a", types: ["Arma"] };
    expect(await updateSheetItem({ worldSlug, itemId, patch })).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("update_sheet_item", {
      p_item_id: itemId,
      p_patch: patch,
    });
  });
});
