import { beforeEach, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { BASE_TEMPLATES } from "@/lib/templates/base";
import { loadTemplateBase } from "./template-base";

const mocks = vi.hoisted(() => ({
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  rpc: vi.fn(),
  live: vi.fn(),
}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    rpc: mocks.rpc,
    from: () => ({ select: () => ({ eq: () => mocks.live() }) }),
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getWorldContext.mockResolvedValue({ id: "w1", myRole: "gm" });
  mocks.getViewAs.mockResolvedValue(null);
  mocks.rpc.mockResolvedValue({ data: "id", error: null });
  mocks.live.mockResolvedValue({ data: [], error: null });
});

test("un jugador y el GM en «Ver como…» no cargan nada", async () => {
  const denied = { error: es.pageTemplates.errors.notAllowed, added: 0 };
  mocks.getWorldContext.mockResolvedValueOnce({ id: "w1", myRole: "player" });
  expect(await loadTemplateBase("eldoria")).toEqual(denied);
  mocks.getViewAs.mockResolvedValueOnce({ id: "p1" });
  expect(await loadTemplateBase("eldoria")).toEqual(denied);
  mocks.getWorldContext.mockResolvedValueOnce(null);
  expect(await loadTemplateBase("eldoria")).toEqual(denied);
  expect(mocks.rpc).not.toHaveBeenCalled();
});

test("suma solo lo que falta: la que ya está no se toca aunque tenga otro nombre", async () => {
  mocks.live.mockResolvedValue({
    data: [
      { name: "Ciudad con puerto", base_key: "place" },
      { name: "facción", base_key: null },
    ],
    error: null,
  });
  expect(await loadTemplateBase("eldoria")).toEqual({
    error: null,
    added: BASE_TEMPLATES.length - 1,
  });
  const sent = mocks.rpc.mock.calls.map(([, args]) => args);
  expect(sent.some((args) => args.p_base_key === "place")).toBe(false);
  expect(sent.find((args) => args.p_base_key === "faction").p_name).toBe("Facción (2)");
});

test("si algo se corta, dice cuántas entraron", async () => {
  mocks.rpc.mockResolvedValueOnce({ data: "id", error: null });
  mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "54000" } });
  expect(await loadTemplateBase("eldoria")).toEqual({
    error: es.pageTemplates.errors.limit,
    added: 1,
  });
});
