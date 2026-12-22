import { describe, expect, it } from "vitest";
import {
  cardHref,
  colorToData,
  directionToData,
  listPlaceable,
  parseCardAddress,
  templateToSurface,
  toPlaceable,
  viewToSurface,
} from "./surface";
import { pageHref } from "@/lib/page-path";
import type { Card } from "@/lib/panels/cards";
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

describe("poner una tarjeta de la lista", () => {
  const page: Card = { href: pageHref("m", A, "El faro"), id: A, title: "El faro", kind: "page" };

  it("una página del árbol: su dirección trae el id corto y se usa el completo", () => {
    expect(page.href).not.toContain(A);
    expect(toPlaceable(page, "m")).toEqual({ type: "page", id: A, title: "El faro" });
    expect(toPlaceable({ ...page, kind: "folder" }, "m")?.type).toBe("page");
  });
  it("mapas y mazmorras salen de su dirección", () => {
    const map: Card = { href: `/w/m/mapas/${B}`, title: "Costa", kind: "map" };
    expect(toPlaceable(map, "m")).toEqual({ type: "map", id: B, title: "Costa" });
    expect(toPlaceable({ ...map, href: `/w/m/mazmorras/${B}`, kind: "dungeon" }, "m")?.type).toBe(
      "dungeon",
    );
  });
  it("una ficha es su página; sin ella, un diario o una herramienta no van", () => {
    const sheet: Card = { href: `/w/m/fichas/${B}`, title: "Nadia", kind: "sheet" };
    expect(toPlaceable(sheet, "m")).toBeNull();
    expect(toPlaceable({ ...sheet, pageId: A }, "m")).toMatchObject({ type: "page", id: A });
    expect(toPlaceable({ ...page, kind: "journal" }, "m")).toBeNull();
    expect(
      toPlaceable({ href: "/w/m/mapas", title: "Mapas", kind: "maps", tool: true }, "m"),
    ).toBeNull();
  });
  it("la lista para elegir no repite", () => {
    const sheet: Card = { href: `/w/m/fichas/${B}`, title: "x", kind: "sheet", pageId: A };
    expect(listPlaceable([page, sheet], "m")).toEqual([
      { type: "page", id: A, title: "El faro", kind: "page" },
    ]);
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
