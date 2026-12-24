import { beforeEach, describe, expect, it } from "vitest";
import type { Table } from "./idb";
import { emptyState, MAX_AGE_MS, OWN_FORMAT, type OfflineState } from "./policy";
import { quickCopy } from "./quick";
import type { OfflineStore, SavedCopy, SavedOwn } from "./store";

const ID = "aaaaaaaa-0000-4000-8000-0000c0ffee01";
let now = 1_800_000_000_000;

const copy = (over: Partial<SavedCopy> = {}): SavedCopy => ({
  account: "ana",
  id: ID,
  version: "v",
  title: "La cueva",
  worldName: "Eldoria",
  worldSlug: "eldoria",
  facts: [],
  blocks: [],
  path: "/w/eldoria/p/la-cueva",
  bytes: 1,
  checkedAt: now,
  openedAt: now,
  ...over,
});
const own = (over: object = {}) =>
  ({
    id: "sheet:f",
    kind: "sheet",
    account: "ana",
    format: OWN_FORMAT,
    bytes: 1,
    checkedAt: now,
    images: [],
    copy: { id: "f", worldSlug: "eldoria", path: "/w/eldoria/fichas/lyra" },
    ...over,
  }) as unknown as SavedOwn;

function device(copies: SavedCopy[], sheets: SavedOwn[] = [], state: Partial<OfflineState> = {}) {
  const table = <T extends { id: string }>(rows: T[]) =>
    ({
      all: async () => rows,
      get: async (id: string) => rows.find((row) => row.id === id),
    }) as unknown as Table<T>;
  return {
    run: (_mode, work) =>
      work({
        state: async () => ({ ...emptyState("ana"), ...state }),
        setState: async () => {},
        copies: table(copies),
        own: table(sheets),
        images: table([]),
      }),
  } as OfflineStore;
}
const open = (href: string, store: OfflineStore, account = "ana") =>
  quickCopy(account, href, now, store);

describe("quickCopy", () => {
  // (el índice dura un minuto: cada prueba empieza mucho después de la anterior)
  beforeEach(() => {
    now += 60 * 60 * 1000;
  });

  it("encuentra una página por su dirección o por su código, y una ficha", async () => {
    const store = device([copy()], [own()]);
    expect(await open("/w/eldoria/p/la-cueva?s=1#b-2", store)).toMatchObject({ kind: "page" });
    expect(await open("/w/eldoria/p/otro-titulo-c0ffee01", store)).toMatchObject({ kind: "page" });
    expect(await open("/w/eldoria/fichas/lyra", store)).toMatchObject({ kind: "sheet" });
    expect(await open("/w/eldoria/p/otra", store)).toBeNull();
    expect(await open("/w/eldoria/mapas", store)).toBeNull();
  });

  it("no muestra lo de otra cuenta, lo vencido, lo de una sesión perdida ni otra forma", async () => {
    const page = "/w/eldoria/p/la-cueva";
    expect(await open(page, device([copy()]), "bruno")).toBeNull();
    now += 60 * 60 * 1000;
    expect(await open(page, device([copy({ account: "bruno" })]))).toBeNull();
    expect(await open(page, device([copy({ checkedAt: now - MAX_AGE_MS - 1 })]))).toBeNull();
    expect(await open(page, device([copy()], [], { closed: true }))).toBeNull();
    now += 60 * 60 * 1000;
    const old = device([], [own({ format: OWN_FORMAT - 1 })]);
    expect(await open("/w/eldoria/fichas/lyra", old)).toBeNull();
  });

  it("lo que se borró deja de mostrarse en el acto, aunque el índice lo recuerde", async () => {
    const page = "/w/eldoria/p/la-cueva";
    expect(await open(page, device([copy()]))).not.toBeNull();
    expect(await open(page, device([]))).toBeNull();
  });
});
