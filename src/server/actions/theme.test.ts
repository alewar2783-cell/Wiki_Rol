import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { FACTORY_THEME } from "@/lib/theme/defaults";
import type { Theme } from "@/lib/theme/schema";
import { resetCampaignTheme, saveTheme, setUseWorldThemes } from "./theme";

const mocks = vi.hoisted(() => ({
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  getResolvedTheme: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/queries/theme", () => ({ getResolvedTheme: mocks.getResolvedTheme }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ rpc: mocks.rpc }),
}));

const worldSlug = "eldoria";
const campaignId = "11111111-1111-4111-8111-111111111111";
const worldTheme: Theme = {
  ...FACTORY_THEME,
  colors: { ...FACTORY_THEME.colors, accent: "#c9a24a" },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockResolvedValue({ id: "world-id", myRole: "gm" });
  mocks.getResolvedTheme.mockResolvedValue(worldTheme);
  mocks.rpc.mockResolvedValue({ data: null, error: null });
});

describe("saveTheme", () => {
  test("en el mundo manda el tema completo y campaña nula", async () => {
    const result = await saveTheme({ worldSlug, campaignId: null, theme: worldTheme, preset: "x" });
    expect(result).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("save_theme", {
      p_world_id: "world-id",
      p_campaign_id: null,
      p_colors: worldTheme.colors,
      // las letras de la app no se escriben: la base no las conoce y un campo ausente las trae de la fábrica
      p_fonts: {},
      p_shape: worldTheme.shape,
      p_background: worldTheme.background,
      p_preset: "x@2",
    });
  });

  test("en una campaña manda solo el diferencial respecto del mundo", async () => {
    const edited: Theme = { ...worldTheme, colors: { ...worldTheme.colors, text: "#ffffff" } };
    await saveTheme({ worldSlug, campaignId, theme: edited });
    expect(mocks.getResolvedTheme).toHaveBeenCalledWith("world-id", null);
    expect(mocks.rpc).toHaveBeenCalledWith("save_theme", {
      p_world_id: "world-id",
      p_campaign_id: campaignId,
      p_colors: { text: "#ffffff" },
      p_fonts: {},
      p_shape: {},
      p_background: {},
      p_preset: "@2",
    });
  });

  test("no se puede guardar una letra de la app donde habría que escribirla", async () => {
    mocks.getResolvedTheme.mockResolvedValue({
      ...worldTheme,
      fonts: { display: "lora", body: "inter" },
    });
    expect(await saveTheme({ worldSlug, campaignId, theme: worldTheme })).toEqual({
      ok: false,
      error: es.theme.errors.appFont,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("una campaña sin cambios vuelve a heredar todo", async () => {
    await saveTheme({ worldSlug, campaignId, theme: worldTheme });
    expect(mocks.rpc).toHaveBeenCalledWith("reset_campaign_theme", {
      p_world_id: "world-id",
      p_campaign_id: campaignId,
    });
  });

  test("un tema inválido se rechaza sin llamar a la base", async () => {
    const bad = { ...worldTheme, colors: { ...worldTheme.colors, bg: "#12345;}" } };
    expect(await saveTheme({ worldSlug, campaignId: null, theme: bad })).toEqual({
      ok: false,
      error: es.theme.errors.invalid,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("una campaña que no es un uuid se rechaza", async () => {
    const result = await saveTheme({ worldSlug, campaignId: "x", theme: worldTheme });
    expect(result.ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("«Ver como…» es solo para mirar", async () => {
    mocks.getViewAs.mockResolvedValue({ id: "p", label: "Lyra" });
    expect(await saveTheme({ worldSlug, campaignId: null, theme: worldTheme })).toEqual({
      ok: false,
      error: es.dice.errors.viewAs,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("traduce los errores de la base", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
    expect(await saveTheme({ worldSlug, campaignId: null, theme: worldTheme })).toEqual({
      ok: false,
      error: es.theme.errors.onlyGm,
    });
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "22023" } });
    expect(await saveTheme({ worldSlug, campaignId: null, theme: worldTheme })).toEqual({
      ok: false,
      error: es.theme.errors.invalid,
    });
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000" } });
    expect(await saveTheme({ worldSlug, campaignId: null, theme: worldTheme })).toEqual({
      ok: false,
      error: es.theme.errors.generic,
    });
  });

  test("un mundo que no existe", async () => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect((await saveTheme({ worldSlug, campaignId: null, theme: worldTheme })).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("resetCampaignTheme", () => {
  test("pide a la base volver a heredar", async () => {
    expect(await resetCampaignTheme({ worldSlug, campaignId })).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("reset_campaign_theme", {
      p_world_id: "world-id",
      p_campaign_id: campaignId,
    });
  });

  test("en «Ver como…» no llama a la base", async () => {
    mocks.getViewAs.mockResolvedValue({ id: "p", label: "Lyra" });
    expect((await resetCampaignTheme({ worldSlug, campaignId })).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("setUseWorldThemes", () => {
  test("cambia solo el perfil propio", async () => {
    expect(await setUseWorldThemes({ enabled: false })).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("set_use_world_themes", { p_enabled: false });
  });

  test("rechaza lo que no es un booleano", async () => {
    expect((await setUseWorldThemes({ enabled: "no" as never })).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
