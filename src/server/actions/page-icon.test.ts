import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { setPageIcon } from "./pages";

const mocks = vi.hoisted(() => ({
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  assetRow: vi.fn(),
  update: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/cache", () => ({ refresh: mocks.refresh, revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    from: (table: string) =>
      table === "assets"
        ? {
            select: () => ({
              eq: () => ({ eq: () => ({ is: () => ({ maybeSingle: mocks.assetRow }) }) }),
            }),
          }
        : {
            update: (values: unknown) => {
              mocks.update(values);
              return { eq: () => ({ eq: async () => ({ error: null }) }) };
            },
          },
  }),
}));

const pageId = "33333333-3333-4333-8333-333333333333";
const assetId = "e1d00000-0000-4000-8000-000000000f77";
const input = (icon: string | null) => ({ worldSlug: "eldoria", pageId, icon });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockResolvedValue({ id: "w", myRole: "gm" });
  mocks.assetRow.mockResolvedValue({ data: { id: assetId }, error: null });
});

describe("setPageIcon", () => {
  test("guarda un emoji", async () => {
    expect(await setPageIcon(input("🏰"))).toEqual({ ok: true });
    expect(mocks.update).toHaveBeenCalledWith({ icon: "🏰" });
  });

  test("guarda una imagen del mundo", async () => {
    expect(await setPageIcon(input(`asset:${assetId}`))).toEqual({ ok: true });
    expect(mocks.update).toHaveBeenCalledWith({ icon: `asset:${assetId}` });
  });

  test("rechaza una imagen que no es de este mundo (o no existe)", async () => {
    mocks.assetRow.mockResolvedValue({ data: null, error: null });
    expect(await setPageIcon(input(`asset:${assetId}`))).toEqual({
      ok: false,
      error: es.theme.pageIcon.errors.invalid,
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  test("rechaza un emoji de 17 letras", async () => {
    expect(await setPageIcon(input("x".repeat(17)))).toEqual({
      ok: false,
      error: es.theme.pageIcon.errors.invalid,
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  test("rechaza un asset: mal escrito", async () => {
    expect(await setPageIcon(input("asset:xyz"))).toEqual({
      ok: false,
      error: es.theme.pageIcon.errors.invalid,
    });
  });

  test("nulo o vacío quita el ícono", async () => {
    expect(await setPageIcon(input(null))).toEqual({ ok: true });
    expect(await setPageIcon(input("  "))).toEqual({ ok: true });
    expect(mocks.update).toHaveBeenNthCalledWith(1, { icon: null });
    expect(mocks.update).toHaveBeenNthCalledWith(2, { icon: null });
  });

  test("solo el GM, y no en «Ver como…»", async () => {
    mocks.getWorldContext.mockResolvedValue({ id: "w", myRole: "player" });
    expect(await setPageIcon(input("🏰"))).toEqual({
      ok: false,
      error: es.theme.pageIcon.errors.onlyGm,
    });
    mocks.getWorldContext.mockResolvedValue({ id: "w", myRole: "gm" });
    mocks.getViewAs.mockResolvedValue({ id: "x" });
    expect(await setPageIcon(input("🏰"))).toEqual({ ok: false, error: es.dice.errors.viewAs });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
