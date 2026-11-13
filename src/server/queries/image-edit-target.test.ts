import { beforeEach, describe, expect, test, vi } from "vitest";
import { readTargetPointer } from "./image-edit-target";

const mocks = vi.hoisted(() => ({
  /** La fila de `pages` que devuelve la lectura (según los filtros que se le pongan). */
  page: null as { id: string; world_id: string; deleted_at?: string | null } | null,
  blocks: [] as { id: string; type: string; content: Record<string, unknown>; children: [] }[],
  getPageBlocks: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/queries/blocks", () => ({
  getPageBlocks: (...args: unknown[]) => mocks.getPageBlocks(...args),
  flattenBlocks: (nodes: unknown[]) => nodes,
}));

const WORLD = "00000000-0000-4000-8000-0000000000a1";
const OTHER_WORLD = "00000000-0000-4000-8000-0000000000a2";
const PAGE = "00000000-0000-4000-8000-0000000000b1";
const BLOCK = "00000000-0000-4000-8000-0000000000c1";
const ASSET = "00000000-0000-4000-8000-0000000000d1";

// Un cliente de mentira: aplica los `.eq(...)`/`.is(...)` a la fila configurada
function fakeSupabase() {
  return {
    from(table: string) {
      const filters: [string, unknown][] = [];
      // `authenticated` no tiene permiso sobre pages.deleted_at: la base responde «permission denied» (data nulo)
      let denied = false;
      const query = {
        select: (columns?: string) => {
          if (columns?.includes("deleted_at")) denied = true;
          return query;
        },
        eq: (column: string, value: unknown) => {
          if (column === "deleted_at") denied = true;
          filters.push([column, value]);
          return query;
        },
        is: (column: string, value: unknown) => {
          if (column === "deleted_at") denied = true;
          filters.push([column, value]);
          return query;
        },
        maybeSingle: async () => {
          const row = table === "pages" ? mocks.page : null;
          const matches =
            !denied &&
            row !== null &&
            filters.every(([column, value]) => (row as Record<string, unknown>)[column] === value);
          return { data: matches ? row : null, error: null };
        },
      };
      return query;
    },
  } as never;
}

beforeEach(() => {
  mocks.page = { id: PAGE, world_id: WORLD, deleted_at: null };
  mocks.blocks = [
    { id: BLOCK, type: "image", content: { asset_id: ASSET, caption: "x" }, children: [] },
  ];
  mocks.getPageBlocks.mockReset();
  mocks.getPageBlocks.mockImplementation(async () => mocks.blocks);
});

describe("readTargetPointer: bloque", () => {
  const target = { kind: "bloque", id: BLOCK, pageId: PAGE } as const;

  test("lee el apuntador de un bloque de imagen de una página de este mundo", async () => {
    const pointer = await readTargetPointer(fakeSupabase(), WORLD, target);
    expect(pointer).toEqual({ assetId: ASSET, blockContent: { asset_id: ASSET, caption: "x" } });
  });

  test("una página de OTRO mundo no se lee (y ni se piden sus bloques)", async () => {
    mocks.page = { id: PAGE, world_id: OTHER_WORLD, deleted_at: null };
    expect(await readTargetPointer(fakeSupabase(), WORLD, target)).toBeNull();
    expect(mocks.getPageBlocks).not.toHaveBeenCalled();
  });

  test("una página que no existe no vale", async () => {
    mocks.page = null;
    expect(await readTargetPointer(fakeSupabase(), WORLD, target)).toBeNull();
  });

  test("no pide columnas sin permiso (pages.deleted_at): con la base real el GM no vería nunca su bloque", async () => {
    expect(await readTargetPointer(fakeSupabase(), WORLD, target)).not.toBeNull();
  });

  test("un bloque que no es de imagen o no apunta a ningún archivo no vale", async () => {
    mocks.blocks = [{ id: BLOCK, type: "paragraph", content: {}, children: [] }];
    expect(await readTargetPointer(fakeSupabase(), WORLD, target)).toBeNull();
    mocks.blocks = [{ id: BLOCK, type: "image", content: {}, children: [] }];
    expect(await readTargetPointer(fakeSupabase(), WORLD, target)).toBeNull();
  });
});
