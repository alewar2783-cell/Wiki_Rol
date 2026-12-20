import { describe, expect, it } from "vitest";
import {
  filterTree,
  pageIdInScope,
  pageInScope,
  playthroughInScope,
  type PageScope,
  type PlaythroughScope,
} from "./playthrough-scope";

const scope: PlaythroughScope = { playthroughId: "p1", campaignId: "c1" };
const world: PageScope = { campaignId: null, playthroughId: null };

describe("pageInScope", () => {
  it("sin filtro todo entra", () => {
    expect(pageInScope(null, { campaignId: "c9", playthroughId: "p9" })).toBe(true);
  });
  it("lo del mundo se hereda", () => expect(pageInScope(scope, world)).toBe(true));
  it("lo de su campaña se hereda", () => {
    expect(pageInScope(scope, { campaignId: "c1", playthroughId: null })).toBe(true);
    expect(pageInScope(scope, { campaignId: "c2", playthroughId: null })).toBe(false);
  });
  it("lo de otra partida sale, aunque sea de la misma campaña", () => {
    expect(pageInScope(scope, { campaignId: null, playthroughId: "p1" })).toBe(true);
    expect(pageInScope(scope, { campaignId: "c1", playthroughId: "p2" })).toBe(false);
  });
});

describe("playthroughInScope", () => {
  it("solo la partida elegida", () => {
    expect(playthroughInScope(scope, "p1")).toBe(true);
    expect(playthroughInScope(scope, "p2")).toBe(false);
    expect(playthroughInScope(null, "p2")).toBe(true);
  });
});

describe("filterTree", () => {
  type Node = { id: string; children: Node[] };
  const scopes = new Map<string, PageScope>([
    ["otra", { campaignId: null, playthroughId: "p2" }],
    ["mia", { campaignId: null, playthroughId: "p1" }],
  ]);
  const tree: Node[] = [
    { id: "mundo", children: [] },
    { id: "otra", children: [{ id: "mundo2", children: [] }] },
    { id: "mia", children: [] },
  ];
  it("quita lo de otra partida y sube a los hijos que sí entran", () => {
    expect(filterTree(tree, scope, scopes).map((node) => node.id)).toEqual([
      "mundo",
      "mundo2",
      "mia",
    ]);
  });
  it("sin filtro devuelve el árbol tal cual", () => {
    expect(filterTree(tree, null, scopes)).toBe(tree);
  });
  it("una página que no se conoce se deja pasar", () => {
    expect(pageIdInScope(scope, scopes, "nueva")).toBe(true);
  });
});
