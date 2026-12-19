import { beforeEach, expect, test, vi } from "vitest";
import { rollDice } from "./dice";

const mocks = vi.hoisted(() => ({ getWorldContext: vi.fn(), rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/server/queries/view-as", () => ({ getViewAs: async () => null }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ rpc: mocks.rpc }),
}));

const input = { worldSlug: "eldoria", formula: "1d20" };
const sentVisibility = () => mocks.rpc.mock.calls[0]?.[1].p_visibility;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rpc.mockResolvedValue({ data: { expression: "1d20", dice: [[7]] }, error: null });
});

test.each([
  ["gm", "gm"],
  ["player", "all"],
])("si no dice quién la ve, la tirada de %s sale «%s»", async (myRole, expected) => {
  mocks.getWorldContext.mockResolvedValue({ id: "w", myRole });
  expect((await rollDice(input)).ok).toBe(true);
  expect(sentVisibility()).toBe(expected);
});

test("el GM puede mostrarla", async () => {
  mocks.getWorldContext.mockResolvedValue({ id: "w", myRole: "gm" });
  await rollDice({ ...input, visibility: "all" });
  expect(sentVisibility()).toBe("all");
});
