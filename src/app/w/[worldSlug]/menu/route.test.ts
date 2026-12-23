import { beforeEach, describe, expect, it, vi } from "vitest";

const { getWorldContext, getWorldMenu } = vi.hoisted(() => ({
  getWorldContext: vi.fn(),
  getWorldMenu: vi.fn(),
}));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext }));
vi.mock("@/server/queries/world-menu", () => ({ getWorldMenu }));

import { GET } from "./route";

const ask = () =>
  GET(new Request("http://localhost/w/eldoria/menu") as never, {
    params: Promise.resolve({ worldSlug: "eldoria" }),
  });

describe("GET /w/<mundo>/menu", () => {
  beforeEach(() => vi.resetAllMocks());

  it("quien no es miembro (o un mundo que no existe) recibe 404 sin cuerpo y no se lee nada", async () => {
    getWorldContext.mockResolvedValue(null);
    const response = await ask();
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
    expect(getWorldMenu).not.toHaveBeenCalled();
  });

  it("el menú no se guarda en ninguna caché: es de quien lo pidió", async () => {
    getWorldContext.mockResolvedValue({ id: "w" });
    getWorldMenu.mockResolvedValue({ key: "k", tree: [] });
    const response = await ask();
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ key: "k", tree: [] });
  });

  it("si la lectura falla responde 503 sin explicar por qué", async () => {
    getWorldContext.mockResolvedValue({ id: "w" });
    getWorldMenu.mockRejectedValue(new Error("detalle interno"));
    const response = await ask();
    expect(response.status).toBe(503);
    expect(await response.text()).toBe("");
  });
});
