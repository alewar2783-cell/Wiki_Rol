import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { setCombatSettings } from "./combat";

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

const worldSlug = "eldoria";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockResolvedValue({ id: "w1", myRole: "gm" });
  mocks.rpc.mockResolvedValue({ data: null, error: null });
});

describe("setCombatSettings", () => {
  test.each([
    ["un sistema desconocido", { worldSlug, system: "dnd", statMap: {} }],
    ["una clave desconocida", { worldSlug, system: "rolleandou", statMap: { suerte: "x" } }],
    ["un valor con mayúsculas", { worldSlug, system: "rolleandou", statMap: { v: "Velocidad!" } }],
    ["un valor vacío", { worldSlug, system: "rolleandou", statMap: { v: "" } }],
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

  test("un 42501 se traduce a un error", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    const result = await setCombatSettings({ worldSlug, system: "none", statMap: {} });
    expect(result.ok).toBe(false);
  });
});
