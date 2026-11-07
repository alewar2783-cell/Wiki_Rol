import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import {
  assignMini,
  createMini,
  deleteMini,
  dismissMini,
  releaseMini,
  restoreMini,
  updateMini,
  uploadMiniPortrait,
} from "./minis";

const mocks = vi.hoisted(() => ({
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  rpc: vi.fn(),
  getUser: vi.fn(),
  storeWebpImage: vi.fn(),
}));

vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ rpc: mocks.rpc, auth: { getUser: mocks.getUser } }),
}));
vi.mock("@/server/upload-image", () => ({ storeWebpImage: mocks.storeWebpImage }));

const id = "11111111-1111-4111-8111-111111111111";
const playthroughId = "22222222-2222-4222-8222-222222222222";
const templateId = "33333333-3333-4333-8333-333333333333";
const ownerId = "44444444-4444-4444-8444-444444444444";
const worldSlug = "eldoria";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockResolvedValue({ id: "w", myRole: "player" });
  mocks.rpc.mockResolvedValue({ data: id, error: null });
});

describe("entradas", () => {
  test.each([
    ["un nombre vacío", () => createMini({ worldSlug, playthroughId, name: "   ", templateId })],
    [
      "un nombre de 81 letras",
      () => createMini({ worldSlug, playthroughId, name: "x".repeat(81), templateId }),
    ],
    ["un id que no es un UUID", () => dismissMini({ worldSlug, id: "x" })],
    ["rondas 10.000", () => updateMini({ worldSlug, id, patch: { roundsLeft: 10000 } })],
    ["rondas con decimales", () => updateMini({ worldSlug, id, patch: { roundsLeft: 1.5 } })],
    ["una clave desconocida", () => updateMini({ worldSlug, id, patch: { poder: 1 } as never })],
    ["un nombre de patch vacío", () => updateMini({ worldSlug, id, patch: { name: " " } })],
    ["un dueño que no es un UUID", () => assignMini({ worldSlug, id, ownerParticipationId: "x" })],
  ])("%s se rechaza sin llamar a la base", async (_name, call) => {
    const result = await call();
    expect(result).toEqual({ ok: false, error: es.sheets.errors.invalid });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("la base", () => {
  test("crear devuelve el id y manda el nombre sin espacios", async () => {
    expect(
      await createMini({
        worldSlug,
        playthroughId,
        name: " Lobo gris ",
        templateId,
        ownerParticipationId: ownerId,
      }),
    ).toEqual({ ok: true, id });
    expect(mocks.rpc).toHaveBeenCalledWith("create_mini_sheet", {
      p_playthrough_id: playthroughId,
      p_name: "Lobo gris",
      p_template_id: templateId,
      p_owner_participation_id: ownerId,
    });
  });

  test("crear sin molde ni dueño no los manda", async () => {
    await createMini({ worldSlug, playthroughId, name: "Sombra" });
    expect(mocks.rpc).toHaveBeenCalledWith("create_mini_sheet", {
      p_playthrough_id: playthroughId,
      p_name: "Sombra",
    });
  });

  test("cada acción llama a su función", async () => {
    await assignMini({ worldSlug, id, ownerParticipationId: ownerId });
    expect(mocks.rpc).toHaveBeenLastCalledWith("assign_mini_sheet", {
      p_sheet_id: id,
      p_owner_participation_id: ownerId,
    });
    await releaseMini({ worldSlug, id });
    expect(mocks.rpc).toHaveBeenLastCalledWith("release_mini_sheet", { p_sheet_id: id });
    await dismissMini({ worldSlug, id });
    expect(mocks.rpc).toHaveBeenLastCalledWith("dismiss_mini_sheet", { p_sheet_id: id });
    await restoreMini({ worldSlug, id });
    expect(mocks.rpc).toHaveBeenLastCalledWith("restore_mini_sheet", { p_sheet_id: id });
    await deleteMini({ worldSlug, id });
    expect(mocks.rpc).toHaveBeenLastCalledWith("delete_mini_sheet", { p_sheet_id: id });
    await updateMini({
      worldSlug,
      id,
      patch: { name: " Búho ", roundsLeft: 3, durationKind: "rounds" },
    });
    expect(mocks.rpc).toHaveBeenLastCalledWith("update_mini_sheet", {
      p_sheet_id: id,
      p_patch: { name: "Búho", roundsLeft: 3, durationKind: "rounds" },
    });
  });

  test("mini_limit muestra el aviso de la base", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: "P0001", message: "mini_limit", hint: "La partida ya tiene 40 mini-fichas." },
    });
    expect(await createMini({ worldSlug, playthroughId, name: "Una más" })).toEqual({
      ok: false,
      error: "La partida ya tiene 40 mini-fichas.",
    });
  });

  test("mini_limit sin aviso usa el texto de siempre", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "mini_limit" } });
    expect(await restoreMini({ worldSlug, id })).toEqual({
      ok: false,
      error: es.minis.errors.limit,
    });
  });

  test("un 42501 se traduce a «no es tu ficha»", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await deleteMini({ worldSlug, id })).toEqual({
      ok: false,
      error: es.sheets.errors.notYours,
    });
  });

  test("un error raro es un error genérico", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "XX000" } });
    expect(await releaseMini({ worldSlug, id })).toEqual({
      ok: false,
      error: es.sheets.errors.generic,
    });
  });
});

describe("«Ver como…»", () => {
  test("no escribe", async () => {
    mocks.getViewAs.mockResolvedValue({ participationId: ownerId });
    expect(await dismissMini({ worldSlug, id })).toEqual({
      ok: false,
      error: es.dice.errors.viewAs,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("un mundo que no existe no escribe", async () => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect(await dismissMini({ worldSlug, id })).toEqual({
      ok: false,
      error: es.sheets.errors.notYours,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("el retrato", () => {
  const form = (sheet = id) => {
    const data = new FormData();
    data.set("worldSlug", worldSlug);
    data.set("sheetId", sheet);
    return data;
  };
  const stored = { image: { assetId: "asset-1" } };

  beforeEach(() => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
    mocks.storeWebpImage.mockResolvedValue(stored);
    mocks.rpc.mockImplementation((name: string) =>
      Promise.resolve({ data: name === "sheet_viewer" ? "owner" : null, error: null }),
    );
  });

  test("un id que no es un UUID se rechaza", async () => {
    expect(await uploadMiniPortrait(form("x"))).toEqual({ error: es.sheets.errors.invalid });
    expect(mocks.storeWebpImage).not.toHaveBeenCalled();
  });

  test("en «Ver como…» no sube nada", async () => {
    mocks.getViewAs.mockResolvedValue({ participationId: ownerId });
    expect(await uploadMiniPortrait(form())).toEqual({ error: es.dice.errors.viewAs });
    expect(mocks.storeWebpImage).not.toHaveBeenCalled();
  });

  test("quien no maneja la mini-ficha no sube nada", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    expect(await uploadMiniPortrait(form())).toEqual({ error: es.sheets.errors.notYours });
    expect(mocks.storeWebpImage).not.toHaveBeenCalled();
  });

  test("el dueño sube el retrato y queda guardado en la mini-ficha", async () => {
    expect(await uploadMiniPortrait(form())).toBe(stored);
    expect(mocks.rpc).toHaveBeenCalledWith("set_mini_portrait", {
      p_sheet_id: id,
      p_asset_id: "asset-1",
    });
  });

  test("si la base lo rechaza, es un error genérico", async () => {
    mocks.rpc.mockImplementation((name: string) =>
      Promise.resolve(
        name === "sheet_viewer"
          ? { data: "gm", error: null }
          : { data: null, error: { code: "22023" } },
      ),
    );
    expect(await uploadMiniPortrait(form())).toEqual({ error: es.sheets.errors.generic });
  });
});
