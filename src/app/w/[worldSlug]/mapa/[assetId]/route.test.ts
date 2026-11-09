import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({ getWorldContext: vi.fn(), getMapImageUrls: vi.fn() }));

vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/storage/map-images", () => ({ getMapImageUrls: mocks.getMapImageUrls }));

const assetId = "e1d00000-0000-4000-8000-000000000f91";
const ctx = (id = assetId) =>
  ({ params: Promise.resolve({ worldSlug: "eldoria", assetId: id }) }) as never;
const request = (search = "") =>
  new NextRequest(`http://localhost/w/eldoria/mapa/${assetId}${search}`);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getWorldContext.mockResolvedValue({ id: "w" });
  mocks.getMapImageUrls.mockResolvedValue({
    url: "https://signed/mapa",
    thumbUrl: "https://signed/mapa-thumb",
  });
});

describe("GET /w/<mundo>/mapa/<id>", () => {
  test("un id que no es uuid da 404 sin consultar nada", async () => {
    const response = await GET(request(), ctx("x"));
    expect(response.status).toBe(404);
    expect(mocks.getWorldContext).not.toHaveBeenCalled();
    expect(mocks.getMapImageUrls).not.toHaveBeenCalled();
  });

  test("quien no es miembro del mundo recibe 404", async () => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect((await GET(request(), ctx())).status).toBe(404);
    expect(mocks.getMapImageUrls).not.toHaveBeenCalled();
  });

  test("una imagen que la sesión no puede leer da 404", async () => {
    mocks.getMapImageUrls.mockResolvedValue(null);
    expect((await GET(request(), ctx())).status).toBe(404);
  });

  test("redirige a la URL firmada y nunca queda en caché del navegador", async () => {
    const response = await GET(request(), ctx());
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://signed/mapa");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  test("con ?t=thumb redirige a la miniatura", async () => {
    const response = await GET(request("?t=thumb"), ctx());
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://signed/mapa-thumb");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  test("cualquier otro valor de t sirve la imagen completa", async () => {
    const response = await GET(request("?t=otra"), ctx());
    expect(response.headers.get("location")).toBe("https://signed/mapa");
  });
});
