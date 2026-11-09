import { beforeEach, describe, expect, test, vi } from "vitest";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({ getWorldContext: vi.fn(), getAudioSignedUrl: vi.fn() }));

vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/storage/audio", () => ({ getAudioSignedUrl: mocks.getAudioSignedUrl }));

const assetId = "e1d00000-0000-4000-8000-000000000f91";
const ctx = (id = assetId) =>
  ({ params: Promise.resolve({ worldSlug: "eldoria", assetId: id }) }) as never;
const request = {} as never;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getWorldContext.mockResolvedValue({ id: "w" });
  mocks.getAudioSignedUrl.mockResolvedValue("https://signed/audio");
});

describe("GET /w/<mundo>/audio/<id>", () => {
  test("un id que no es uuid da 404 sin pedir nada", async () => {
    const response = await GET(request, ctx("x"));
    expect(response.status).toBe(404);
    expect(mocks.getAudioSignedUrl).not.toHaveBeenCalled();
  });

  test("quien no es miembro del mundo recibe 404", async () => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect((await GET(request, ctx())).status).toBe(404);
  });

  test("un audio que la sesión no puede leer da 404", async () => {
    mocks.getAudioSignedUrl.mockResolvedValue(null);
    expect((await GET(request, ctx())).status).toBe(404);
  });

  test("redirige a la URL firmada y nunca queda en caché del navegador", async () => {
    const response = await GET(request, ctx());
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://signed/audio");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});
