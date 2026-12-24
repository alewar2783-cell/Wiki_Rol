import { describe, expect, test, vi } from "vitest";
import { removeLeftovers } from "./leftovers";

vi.mock("server-only", () => ({}));
vi.mock("@/server/queries/assets", () => ({ WORLD_ASSETS_BUCKET: "world-assets" }));

type Client = Parameters<typeof removeLeftovers>[0];

/** Un almacenamiento con `files` sobrantes, que da y borra de a `batch`. */
function fake(files: string[], { batch = 2, stuck = false } = {}) {
  const left = [...files];
  const rpc = vi.fn(async (_name: string, _args: object) => ({
    data: left.slice(0, batch),
    error: null,
  }));
  const remove = vi.fn(async (paths: string[]) => ({
    data: stuck ? [] : left.splice(0, paths.length),
    error: null,
  }));
  const client = { rpc, storage: { from: () => ({ remove }) } } as unknown as Client;
  return { client, left, rpc, remove };
}

describe("removeLeftovers", () => {
  test("borra de a tandas hasta que no queda nada", async () => {
    const { client, left, rpc, remove } = fake(["a", "b", "c"]);
    expect(await removeLeftovers(client, "mundo")).toBe(true);
    expect(left).toEqual([]);
    expect(remove).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenCalledWith("leftover_files", { p_world_id: "mundo" });
  });

  test("si no hay nada, no pide borrar", async () => {
    const { client, remove } = fake([]);
    expect(await removeLeftovers(client)).toBe(true);
    expect(remove).not.toHaveBeenCalled();
  });

  test("si el almacenamiento no borra ninguno, corta y lo dice", async () => {
    const { client, remove } = fake(["a"], { stuck: true });
    expect(await removeLeftovers(client)).toBe(false);
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
