import { beforeEach, describe, expect, test, vi } from "vitest";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({ getWorldContext: vi.fn(), getImageUrls: vi.fn() }));

vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/queries/assets", () => ({ getImageUrls: mocks.getImageUrls }));

const assetId = "e1d00000-0000-4000-8000-000000000f77";
const ctx = (id = assetId) =>
  ({ params: Promise.resolve({ worldSlug: "eldoria", assetId: id }) }) as never;
const request = (query = "") =>
  ({ nextUrl: new URL(`http://x/w/eldoria/imagen/${assetId}${query}`) }) as never;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getWorldContext.mockResolvedValue({ id: "w" });
  mocks.getImageUrls.mockResolvedValue({
    [assetId]: { url: "https://signed/full", thumbUrl: "https://signed/thumb" },
  });
});

describe("GET /w/<mundo>/imagen/<id>", () => {
  test("un id que no es uuid da 404 sin pedir nada", async () => {
    const response = await GET(request(), ctx("x"));
    expect(response.status).toBe(404);
    expect(mocks.getImageUrls).not.toHaveBeenCalled();
  });

  test("quien no es miembro del mundo recibe 404", async () => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect((await GET(request(), ctx())).status).toBe(404);
  });

  test("una imagen que la sesión no puede leer da 404", async () => {
    mocks.getImageUrls.mockResolvedValue({});
    expect((await GET(request(), ctx())).status).toBe(404);
  });

  test("redirige a la URL firmada, con caché corta y privada", async () => {
    const response = await GET(request(), ctx());
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://signed/full");
    expect(response.headers.get("cache-control")).toBe("private, max-age=300");
  });

  test("con ?t=thumb redirige a la miniatura", async () => {
    const response = await GET(request("?t=thumb"), ctx());
    expect(response.headers.get("location")).toBe("https://signed/thumb");
  });
});
