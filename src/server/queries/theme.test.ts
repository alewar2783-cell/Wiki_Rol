import { beforeEach, describe, expect, test, vi } from "vitest";
import { FACTORY_THEME, LEGACY_FACTORY_THEME } from "@/lib/theme/defaults";
import { getResolvedTheme, getThemeCampaignId, getUseWorldThemes } from "./theme";

const mocks = vi.hoisted(() => ({
  results: {} as Record<string, unknown>,
  calls: [] as string[][],
}));

// Un cliente de mentira: cualquier cadena de filtros termina en el resultado configurado para esa tabla
function chain(table: string) {
  const proxy: Record<string, unknown> = {};
  const handler =
    (name: string) =>
    (...args: unknown[]) => {
      mocks.calls.push([table, name, ...args.map(String)]);
      return proxy;
    };
  for (const name of ["select", "eq", "in", "or", "is"]) proxy[name] = handler(name);
  proxy.maybeSingle = () => Promise.resolve({ data: mocks.results[table] ?? null });
  proxy.then = (resolve: (value: unknown) => void) => resolve({ data: mocks.results[table] ?? [] });
  return proxy;
}

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    from: chain,
    auth: { getClaims: async () => ({ data: { claims: { sub: "user-1" } } }) },
  }),
}));

const gm = {
  id: "w",
  myRole: "gm",
  activeParticipationId: null,
  currentPlaythrough: null,
} as never;

beforeEach(() => {
  mocks.results = {};
  mocks.calls = [];
});

describe("getThemeCampaignId", () => {
  test("«Ver como…» manda la campaña de esa participación", async () => {
    mocks.results.participations = { playthroughs: { campaign_id: "camp-ver" } };
    expect(await getThemeCampaignId(gm, { id: "part-1" })).toBe("camp-ver");
    expect(mocks.calls).toContainEqual(["participations", "eq", "id", "part-1"]);
  });

  const player = {
    id: "w",
    myRole: "player",
    activeParticipationId: "part-9",
    myParticipations: [
      { id: "part-8", playthroughId: "pt-8" },
      { id: "part-9", playthroughId: "pt-9" },
    ],
    selectorPlaythroughs: [
      { id: "pt-8", campaignId: "camp-otra" },
      { id: "pt-9", campaignId: "camp-ana" },
    ],
  };

  test("un jugador usa la campaña de su participación activa, sin otra lectura", async () => {
    expect(await getThemeCampaignId(player as never, null)).toBe("camp-ana");
    expect(mocks.calls).toEqual([]);
  });

  test("un jugador sin participación activa no tiene campaña", async () => {
    const idle = { ...player, activeParticipationId: null } as never;
    expect(await getThemeCampaignId(idle, null)).toBeNull();
  });

  test("el GM usa la campaña de su partida en curso, sin otra lectura", async () => {
    const world = {
      ...(gm as object),
      currentPlaythrough: { id: "pt-1", name: "Los Lobos", campaignId: "camp-gm" },
    } as never;
    expect(await getThemeCampaignId(world, null)).toBe("camp-gm");
    expect(mocks.calls).toEqual([]);
  });

  test("el GM sin partida en curso solo ve el tema del mundo", async () => {
    expect(await getThemeCampaignId(gm, null)).toBeNull();
  });
});

describe("getResolvedTheme", () => {
  const worldRow = {
    campaign_id: null,
    colors: { accent: "#c9a24a", text: "#f0f0f0" },
    fonts: { display: "lora" },
    shape: {},
    background: {},
    preset: "pixel@2",
  };

  test("sin filas es el tema de fábrica", async () => {
    expect(await getResolvedTheme("w", null)).toEqual(FACTORY_THEME);
  });

  test("el mundo se mezcla sobre la fábrica y la campaña sobre el mundo", async () => {
    mocks.results.themes = [
      worldRow,
      { ...worldRow, campaign_id: "camp-1", colors: { accent: "#b04a4a" }, fonts: {} },
    ];
    const theme = await getResolvedTheme("w", "camp-1");
    expect(theme.colors.accent).toBe("#b04a4a");
    expect(theme.colors.text).toBe("#f0f0f0");
    expect(theme.fonts.display).toBe("lora");
    expect(theme.colors.bg).toBe(FACTORY_THEME.colors.bg);
  });

  test("un tema guardado antes del rediseño se completa con la fábrica de entonces", async () => {
    mocks.results.themes = [{ ...worldRow, preset: "pixel" }];
    const theme = await getResolvedTheme("w", null);
    expect(theme.colors.accent).toBe("#c9a24a");
    expect(theme.colors.bg).toBe(LEGACY_FACTORY_THEME.colors.bg);
    expect(theme.fonts).toEqual({ display: "lora", body: "inter" });
    expect(theme.shape.shadow).toBe("none");
  });

  test("el tema de otra campaña no se aplica", async () => {
    mocks.results.themes = [
      worldRow,
      { ...worldRow, campaign_id: "otra", colors: { accent: "#000000" } },
    ];
    expect((await getResolvedTheme("w", "camp-1")).colors.accent).toBe("#c9a24a");
    expect((await getResolvedTheme("w", null)).colors.accent).toBe("#c9a24a");
  });

  test("lo guardado que no valida se descarta y queda lo de fábrica", async () => {
    mocks.results.themes = [{ ...worldRow, colors: { accent: "#zzzzzz;}", text: "#f0f0f0" } }];
    const theme = await getResolvedTheme("w", null);
    expect(theme.colors.accent).toBe(FACTORY_THEME.colors.accent);
    expect(theme.colors.text).toBe("#f0f0f0");
  });
});

describe("getUseWorldThemes", () => {
  test("por defecto sí, y respeta el perfil", async () => {
    expect(await getUseWorldThemes()).toBe(true);
    mocks.results.profiles = { use_world_themes: false };
    expect(await getUseWorldThemes()).toBe(false);
  });
});
