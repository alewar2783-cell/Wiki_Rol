import { beforeEach, describe, expect, it, vi } from "vitest";

const { read } = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@/server/queries/roll-log", () => ({ getRollLog: read }));

import { NextRequest } from "next/server";
import { GET } from "./route";

const ask = () =>
  GET(new NextRequest("http://localhost/w/eldoria/tiradas"), {
    params: Promise.resolve({ worldSlug: "eldoria" }),
  });

describe("GET /w/<mundo>/tiradas", () => {
  beforeEach(() => vi.resetAllMocks());

  it("quien no es miembro (o un mundo que no existe) recibe 404 sin cuerpo", async () => {
    read.mockResolvedValue(null);
    const response = await ask();
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
  });

  it("no se guarda en ninguna caché: es de quien lo pidió", async () => {
    read.mockResolvedValue({ entries: [] });
    const response = await ask();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("si la lectura falla responde 503 sin explicar por qué", async () => {
    read.mockRejectedValue(new Error("detalle interno"));
    const response = await ask();
    expect(response.status).toBe(503);
    expect(await response.text()).toBe("");
  });
});
