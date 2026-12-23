import { describe, expect, it } from "vitest";
import { emptyState, MAX_AGE_MS, OWN_FORMAT } from "@/lib/offline/policy";
import type { SavedCopy, SavedOwn } from "@/lib/offline/store";
import { readable } from "./data";
import { viewFor, wantsSomething } from "./paths";

const NOW = 1_800_000_000_000;
const PAGE = "e1d00000-0000-4000-8000-0000000000a1";
const SHEET = "e1d00000-0000-4000-8000-0000000000b1";
const JOURNAL = "e1d00000-0000-4000-8000-0000000000c1";
const CHAPTER = "e1d00000-0000-4000-8000-0000000000d1";

const page = (over: object = {}) =>
  ({
    id: PAGE,
    account: "ana",
    title: "Faro",
    worldSlug: "eldoria",
    path: "/w/eldoria/p/faro",
    checkedAt: NOW,
    openedAt: NOW,
    ...over,
  }) as unknown as SavedCopy;
const own = (kind: "sheet" | "journal", over: object = {}) =>
  ({
    kind,
    id: kind,
    account: "ana",
    format: OWN_FORMAT,
    checkedAt: NOW,
    copy:
      kind === "sheet"
        ? { id: SHEET, worldSlug: "eldoria", path: "/w/eldoria/fichas/lyra" }
        : {
            id: JOURNAL,
            worldSlug: "eldoria",
            path: "/w/eldoria/p/diario-de-lyra",
            chapters: [{ id: CHAPTER }],
          },
    ...over,
  }) as unknown as SavedOwn;

describe("readable", () => {
  it("solo muestra lo de la cuenta que lo guardó, sin vencer y de una forma conocida", () => {
    const old = NOW - MAX_AGE_MS - 1;
    const saved = readable(
      emptyState("ana"),
      [page(), page({ id: "otra", account: "bruno" }), page({ id: "vieja", checkedAt: old })],
      [
        own("sheet"),
        own("sheet", { format: OWN_FORMAT + 1 }),
        own("journal", { checkedAt: old }),
        own("journal", { account: "bruno" }),
      ],
      NOW,
    );
    expect(saved.pages.map((one) => one.id)).toEqual([PAGE]);
    expect([saved.sheets.length, saved.journals.length]).toEqual([1, 0]);
  });

  it("sin cuenta no hay nada", () => {
    const { pages, sheets } = readable(null, [page()], [own("sheet")], NOW);
    expect([pages, sheets]).toEqual([[], []]);
  });
});

describe("viewFor", () => {
  const saved = readable(emptyState("ana"), [page()], [own("sheet"), own("journal")], NOW);

  it("abre cada cosa por su dirección o por la que lleva el id, entero o corto", () => {
    const wiki = { tab: "wiki", id: PAGE };
    for (const path of ["faro", "Faro/", PAGE, `otro-titulo-${PAGE.slice(-8)}`])
      expect(viewFor(saved, `/w/eldoria/p/${path}`)).toEqual(wiki);
    expect(viewFor(saved, `/w/eldoria/fichas/${SHEET}`)).toEqual({ tab: "sheet", id: SHEET });
    expect(viewFor(saved, "/w/eldoria/fichas/lyra")).toEqual({ tab: "sheet", id: SHEET });
  });

  it("un capítulo se abre desde el diario o por su propia dirección", () => {
    const chapter = { tab: "journal", id: JOURNAL, chapter: CHAPTER };
    expect(viewFor(saved, "/w/eldoria/p/diario-de-lyra", `?s=${CHAPTER}`)).toEqual(chapter);
    expect(viewFor(saved, `/w/eldoria/p/${CHAPTER}`)).toEqual(chapter);
    const list = { tab: "journal", id: JOURNAL, chapter: null };
    expect(viewFor(saved, "/w/eldoria/p/diario-de-lyra", "?s=borrado")).toEqual(list);
    expect(viewFor(saved, "/w/eldoria/diario")).toEqual(list);
  });

  it("lo que no está guardado, u otro mundo, va a la lista", () => {
    for (const path of ["/w/eldoria/p/isla", "/w/otro/p/faro", "/panel", "/w/eldoria/p/%E0%A4%A"])
      expect(viewFor(saved, path)).toEqual({ tab: "home" });
    expect(wantsSomething("/w/eldoria/p/isla")).toBe(true);
    expect(wantsSomething("/panel")).toBe(false);
  });
});
