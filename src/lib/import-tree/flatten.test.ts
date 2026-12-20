import { describe, expect, it } from "vitest";
import type { PageDraft } from "@/lib/notion-import/types";
import { flattenFolders } from "./flatten";

const page = (
  key: string,
  parentKey: string | null,
  kind: "page" | "folder",
  blocks = 0,
): PageDraft => ({
  key,
  id: null,
  title: key,
  kind,
  parentKey,
  order: 0,
  blocks: Array.from({ length: blocks }, (_, tempId) => ({
    tempId,
    parentTempId: null,
    type: "paragraph",
    content: {},
  })),
  properties: [],
});

describe("flattenFolders", () => {
  it("la carpeta con una sola página adentro no se crea: la página sube", () => {
    const out = flattenFolders([
      page("wiki", null, "folder"),
      page("a", "wiki", "page", 1),
      page("b", "wiki", "page", 1),
      page("monstruos", "wiki", "folder"),
      page("mimicos", "monstruos", "page", 1),
    ]);
    expect(out.pages.map((p) => [p.key, p.parentKey])).toEqual([
      ["a", null],
      ["b", null],
      ["mimicos", null],
    ]);
    expect([...out.removed].sort()).toEqual(["monstruos", "wiki"]);
  });

  it("no repite la carpeta raíz y encadena las que quedan con un solo hijo", () => {
    const out = flattenFolders([
      page("raiz", null, "folder"),
      page("medio", "raiz", "folder"),
      page("x", "medio", "page", 2),
    ]);
    expect(out.pages.map((p) => [p.key, p.parentKey])).toEqual([["x", null]]);
  });

  it("deja las carpetas con varias cosas, las que tienen texto y las que se piden conservar", () => {
    const out = flattenFolders(
      [
        page("c", null, "folder"),
        page("1", "c", "page", 1),
        page("2", "c", "page", 1),
        page("orig", null, "folder"),
        page("solo", "orig", "page", 1),
        page("otra", null, "page", 1),
      ],
      { keep: (p) => p.key === "orig" },
    );
    expect(out.pages.map((p) => p.key)).toEqual(["c", "1", "2", "orig", "solo", "otra"]);
    expect(out.removed.size).toBe(0);
  });
});
