import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import {
  addSheetField,
  changeSheetField,
  deleteSheetField,
  setSheetFieldHidden,
  setSheetModulePublic,
  updateSheetField,
} from "./sheets";

const mocks = vi.hoisted(() => ({
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("next/cache", () => ({ refresh: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/server/queries/blocks", () => ({ getPageBlocks: vi.fn() }));
vi.mock("@/server/upload-image", () => ({ storeWebpImage: vi.fn() }));
vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ rpc: mocks.rpc }),
}));

const fieldId = "11111111-1111-4111-8111-111111111111";
const worldSlug = "eldoria";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockResolvedValue({ id: "w", myRole: "player" });
  mocks.rpc.mockResolvedValue({ data: {}, error: null });
});

describe("entradas", () => {
  test("rechaza un fieldId que no es un UUID", async () => {
    const outcome = await changeSheetField({ worldSlug, fieldId: "x", value: { number: 1 } });
    expect(outcome).toEqual({ ok: false, error: es.sheets.errors.invalid });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("rechaza un tipo de campo desconocido", async () => {
    const outcome = await addSheetField({
      worldSlug,
      moduleId: fieldId,
      label: "Nuevo",
      kind: "torta" as "text",
    });
    expect(outcome).toEqual({ ok: false, error: es.sheets.errors.invalid });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("rechaza una tirada que el motor de dados no entiende", async () => {
    const outcome = await changeSheetField({ worldSlug, fieldId, value: { notation: "hola" } });
    expect(outcome).toEqual({ ok: false, error: es.sheets.errors.invalid });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("«Ver como…» es solo lectura", () => {
  test("ninguna acción llega a la base", async () => {
    mocks.getViewAs.mockResolvedValue({ id: "p" });
    const viewAs = { ok: false, error: es.dice.errors.viewAs };
    const moduleId = fieldId;
    expect(await changeSheetField({ worldSlug, fieldId, value: { number: 1 } })).toEqual(viewAs);
    expect(await addSheetField({ worldSlug, moduleId, label: "A", kind: "text" })).toEqual(viewAs);
    expect(await updateSheetField({ worldSlug, fieldId, label: "A" })).toEqual(viewAs);
    expect(await deleteSheetField({ worldSlug, fieldId })).toEqual(viewAs);
    expect(await setSheetModulePublic({ worldSlug, moduleId, isPublic: true })).toEqual(viewAs);
    expect(await setSheetFieldHidden({ worldSlug, fieldId, isHidden: true })).toEqual(viewAs);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("errores de la base", () => {
  test.each([
    ["42501", es.sheets.errors.notYours],
    ["22023", es.sheets.errors.invalid],
    ["23505", es.sheets.errors.duplicate],
    ["XX000", es.sheets.errors.generic],
  ])("%s se explica", async (code, message) => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code, message: "x" } });
    const outcome = await changeSheetField({ worldSlug, fieldId, value: { number: 1 } });
    expect(outcome).toEqual({ ok: false, error: message });
  });

  test("un cambio bueno llega con sus datos", async () => {
    const outcome = await changeSheetField({ worldSlug, fieldId, value: { number: 17 } });
    expect(outcome).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("change_sheet_field", {
      p_field_id: fieldId,
      p_value: { number: 17 },
    });
  });
});
