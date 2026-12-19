import { describe, expect, it } from "vitest";
import {
  cardHref,
  colorToData,
  directionToData,
  parseCardAddress,
  templateToSurface,
  viewToSurface,
} from "./surface";
import type { BoardView } from "./types";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const E = "33333333-3333-4333-8333-333333333333";

const view = (kind: "canvas" | "tree"): BoardView => ({
  board: { id: A, kind, name: "Intriga", template: kind === "tree" ? "family" : "blank" },
  nodes: [
    { id: A, x: 1, y: 2, card: { type: "page", id: B, title: "Aldric" }, note: null },
    { id: B, x: 3, y: 4, card: null, note: "Una nota\nde dos líneas" },
  ],
  edges: [
    {
      id: E,
      source: A,
      target: B,
      label: "",
      color: "gold",
      directed: true,
      type: "hijo",
      bothWays: false,
    },
  ],
});

describe("viewToSurface", () => {
  it("usa el título de la tarjeta o la primera línea de la nota", () => {
    const { nodes } = viewToSurface(view("canvas"));
    expect(nodes.map((n) => n.title)).toEqual(["Aldric", "Una nota"]);
  });
  it("en un lienzo traduce el color y no usa el tipo", () => {
    const [e] = viewToSurface(view("canvas")).edges;
    expect(e).toMatchObject({
      from: A,
      to: B,
      color: "warning",
      type: null,
      direction: "forward",
      label: null,
    });
  });
  it("en un árbol manda el tipo y no el color", () => {
    const [e] = viewToSurface(view("tree")).edges;
    expect(e).toMatchObject({ type: "hijo", color: null });
  });
  it("ambas puntas", () => {
    const v = view("canvas");
    v.edges[0]!.bothWays = true;
    expect(viewToSurface(v).edges[0]!.direction).toBe("both");
  });
});

describe("hacia la base", () => {
  it("colores y puntas", () => {
    expect(colorToData("danger")).toBe("red");
    expect(colorToData(null)).toBe("gray");
    expect(directionToData("both")).toEqual({ directed: true, bothWays: true });
    expect(directionToData("none")).toEqual({ directed: false, bothWays: false });
    expect(directionToData(undefined)).toEqual({ directed: false, bothWays: false });
  });
  it("plantillas", () => {
    expect(templateToSurface("blank")).toBe("blanco");
    expect(templateToSurface("court")).toBe("corte");
  });
});

describe("direcciones", () => {
  it("lee las de este mundo y rechaza el resto", () => {
    expect(parseCardAddress(`/w/mundo/p/${A}`, "mundo")).toEqual({ type: "page", id: A });
    expect(parseCardAddress(`/w/mundo/mapas/${A}`, "mundo")).toEqual({ type: "map", id: A });
    expect(parseCardAddress(`/w/otro/p/${A}`, "mundo")).toBeNull();
    expect(parseCardAddress(`/w/mundo/p/no-es-id`, "mundo")).toBeNull();
    expect(parseCardAddress(`/w/mundo/p/${A}/x`, "mundo")).toBeNull();
    expect(parseCardAddress(`/w/mundo/ajustes`, "mundo")).toBeNull();
  });
  it("arma el enlace de cada tipo", () => {
    expect(cardHref("m", { type: "dungeon", id: A, title: "x" })).toBe(`/w/m/mazmorras/${A}`);
    expect(cardHref("m", { type: "board", id: A, title: "x" })).toBe(`/w/m/tableros/${A}`);
  });
});
