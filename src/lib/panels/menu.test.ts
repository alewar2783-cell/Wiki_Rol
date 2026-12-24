import { describe, expect, it } from "vitest";
import type { Card, Section } from "@/lib/panels/cards";
import {
  ancestorsOf,
  findNode,
  menuKey,
  pageCards,
  treeIds,
  withMenu,
  type WorldMenu,
} from "./menu";

type Node = WorldMenu["tree"][number];

const node = (id: string, title: string, extra: Partial<Node> = {}): Node => ({
  id,
  parentId: null,
  kind: "page",
  title,
  icon: null,
  position: "a0",
  knownByActive: true,
  visibility: null,
  collectionId: null,
  ownCollectionId: null,
  children: [],
  ...extra,
});

const id = (n: number) => `e1d00000-0000-4000-8000-00000000000${n}`;
const cave = node(id(2), "La cueva", { knownByActive: false });
const tree = [node(id(1), "Lugares", { kind: "folder", children: [cave] }), node(id(3), "Suelta")];

const menu: WorldMenu = {
  key: "k",
  tree,
  diaries: [node(id(4), "Diario de Lyra")],
  apart: [node(id(5), "Original de Lyra")],
  loose: { boards: [], media: { audio: [], image: [] } },
};
const tool: Card = { href: "/w/eldoria/mapas", title: "Mapas", kind: "maps", tool: true };
const sections: Section[] = [
  { id: "wiki", title: "Wiki", groups: [] },
  {
    id: "people",
    title: "Personajes",
    groups: [{ title: "Diarios", cards: [], folder: true, fill: "diaries" }],
  },
];

describe("el menú del mundo (T8)", () => {
  it("lista las páginas en el orden del árbol, con su carpeta y el aviso de no conocida", () => {
    const cards = pageCards("eldoria", tree);
    expect(cards.map((card) => card.title)).toEqual(["Lugares", "La cueva", "Suelta"]);
    expect(cards[1]).toMatchObject({ note: "Lugares", kind: "page", unknown: true });
    expect(cards[0]).toMatchObject({ kind: "folder" });
  });

  it("suma las páginas a las tarjetas del marco y completa los diarios de Personajes", () => {
    const all = withMenu("eldoria", menu, [tool], sections);
    expect(all.cards.map((card) => card.title)).toEqual([
      "Lugares",
      "La cueva",
      "Suelta",
      "Diario de Lyra",
      "Original de Lyra",
      "Mapas",
    ]);
    expect(all.cards[3]).toMatchObject({ kind: "journal", apart: true });
    expect(all.sections[1]?.groups[0]?.cards.map((card) => card.title)).toEqual(["Diario de Lyra"]);
  });

  it("encuentra una página en cualquier nivel", () => {
    expect(findNode(tree, id(2))?.title).toBe("La cueva");
    expect(findNode(tree, id(9))).toBeUndefined();
    expect(treeIds(tree)).toEqual(new Set([id(1), id(2), id(3)]));
  });

  it("dice qué páginas contienen a otra, de afuera hacia adentro", () => {
    const deep = [node(id(6), "Ficha de Lyra", { children: tree })];
    expect(ancestorsOf(deep, id(2)).map((page) => page.title)).toEqual([
      "Ficha de Lyra",
      "Lugares",
    ]);
    expect(ancestorsOf(deep, id(6))).toEqual([]);
    expect(ancestorsOf(deep, id(9))).toEqual([]);
  });

  it("cambia de clave con cada forma de mirar: el menú del GM no sirve para «Ver como…»", () => {
    const look = {
      worldId: "w",
      isGm: true,
      viewAs: null,
      scope: null,
      participation: null,
    } as const;
    const keys = [
      menuKey(look),
      menuKey({ ...look, viewAs: "p" }),
      menuKey({ ...look, scope: "p" }),
      menuKey({ ...look, participation: "p" }),
      menuKey({ ...look, isGm: false }),
      menuKey({ ...look, worldId: "otro" }),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });
});
