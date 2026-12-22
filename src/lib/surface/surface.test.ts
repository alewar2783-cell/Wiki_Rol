import { describe, expect, it } from "vitest";
import { isCardAddress, newId } from "./card";
import { arrowsFor, clipToRect, edgeShape, rectsOverlap } from "./geometry";
import { emptyHistory, record, redo, undo, type SurfaceOp } from "./history";
import { tidyTree, type LayoutNode } from "./layout";
import { edgeText, relationsOf, TEMPLATE_IDS } from "./templates";
import type { SurfaceEdge } from "./types";
import {
  dropPoint,
  fitView,
  MAX_ZOOM,
  MIN_ZOOM,
  pinchView,
  revealRect,
  screenToWorld,
  wheelFactor,
  zoomAt,
} from "./viewport";

describe("encuadre", () => {
  const view = { x: 40, y: -20, z: 1 };

  it("el zoom deja quieto el punto bajo el cursor y respeta los límites", () => {
    const at = { x: 100, y: 80 };
    const world = screenToWorld(view, at);
    for (const factor of [2, 0.5, 1000, 0.0001]) {
      const next = zoomAt(view, at, factor);
      expect(screenToWorld(next, at).x).toBeCloseTo(world.x);
      expect(screenToWorld(next, at).y).toBeCloseTo(world.y);
      expect(next.z).toBeGreaterThanOrEqual(MIN_ZOOM);
      expect(next.z).toBeLessThanOrEqual(MAX_ZOOM);
    }
  });

  it("lo soltado queda centrado en el cursor con cualquier zoom y desplazamiento", () => {
    const size = { w: 160, h: 56 };
    expect(dropPoint({ x: 0, y: 0, z: 1 }, { x: 200, y: 100 }, size)).toEqual({ x: 120, y: 72 });
    expect(dropPoint({ x: 40, y: -20, z: 0.5 }, { x: 200, y: 100 }, size)).toEqual({
      x: 240,
      y: 212,
    });
    expect(dropPoint({ x: 40, y: -20, z: 2 }, { x: 200, y: 100 }, size)).toEqual({ x: 0, y: 32 });
  });

  it("la rueda acerca hacia arriba y aleja hacia abajo", () => {
    expect(wheelFactor(-100, 0, false)).toBeGreaterThan(1);
    expect(wheelFactor(100, 0, false)).toBeLessThan(1);
    expect(wheelFactor(-3, 1, false)).toBeGreaterThan(1);
  });

  it("el pellizco escala y sigue a los dedos", () => {
    const next = pinchView(
      view,
      [
        { x: 100, y: 100 },
        { x: 200, y: 100 },
      ],
      [
        { x: 120, y: 150 },
        { x: 320, y: 150 },
      ],
    );
    expect(next.z).toBeCloseTo(2);
    expect(screenToWorld(next, { x: 220, y: 150 })).toEqual(
      screenToWorld(view, { x: 150, y: 100 }),
    );
  });

  it("ver todo deja todo adentro del contenedor", () => {
    const rects = [
      { x: -500, y: -300, w: 160, h: 60 },
      { x: 900, y: 700, w: 160, h: 60 },
    ];
    const v = fitView(rects, { w: 375, h: 600 });
    for (const r of rects) {
      expect(r.x * v.z + v.x).toBeGreaterThanOrEqual(0);
      expect((r.x + r.w) * v.z + v.x).toBeLessThanOrEqual(375);
      expect((r.y + r.h) * v.z + v.y).toBeLessThanOrEqual(600);
    }
    expect(fitView([], { w: 100, h: 100 }).z).toBe(1);
  });

  it("revela una tarjeta que quedó afuera y no mueve una visible", () => {
    const size = { w: 300, h: 300 };
    const start = { x: 0, y: 0, z: 1 };
    expect(revealRect(start, { x: 20, y: 20, w: 50, h: 50 }, size)).toBe(start);
    const moved = revealRect(start, { x: 500, y: -90, w: 50, h: 50 }, size);
    expect(500 + moved.x + 50).toBeLessThanOrEqual(300);
    expect(-90 + moved.y).toBeGreaterThanOrEqual(0);
  });
});

describe("geometría", () => {
  const a = { x: 0, y: 0, w: 100, h: 50 };
  const b = { x: 300, y: 0, w: 100, h: 50 };

  it("recorta la línea en el borde de cada tarjeta", () => {
    expect(clipToRect(a, { x: 1000, y: 25 })).toEqual({ x: 100, y: 25 });
    expect(clipToRect(a, { x: 50, y: 500 })).toEqual({ x: 50, y: 50 });
    expect(edgeShape(a, b).points).toEqual([
      { x: 100, y: 25 },
      { x: 300, y: 25 },
    ]);
  });

  it("en escuadra sale por abajo y entra por arriba", () => {
    const { points } = edgeShape(a, { x: 200, y: 200, w: 100, h: 50 }, true);
    expect(points[0]).toEqual({ x: 50, y: 50 });
    expect(points.at(-1)).toEqual({ x: 250, y: 200 });
    expect(edgeShape(a, b, true).points[0]).toEqual({ x: 100, y: 25 });
  });

  it("pone las puntas según la dirección", () => {
    const { points } = edgeShape(a, b);
    expect(arrowsFor(points, "none")).toHaveLength(0);
    expect(arrowsFor(points, "forward")[0]).toMatch(/^M300 25/);
    expect(arrowsFor(points, "both")).toHaveLength(2);
  });
});

describe("deshacer y rehacer", () => {
  const move: SurfaceOp = {
    type: "move",
    before: [{ id: "a", x: 0, y: 0 }],
    after: [{ id: "a", x: 9, y: 9 }],
  };

  it("invierte y vuelve a aplicar, y un cambio nuevo borra lo rehacible", () => {
    const h = record(emptyHistory, move);
    const undone = undo(h)!;
    expect(undone.apply).toEqual({ type: "move", before: move.after, after: move.before });
    expect(redo(undone.history)!.apply).toEqual(move);
    expect(record(undone.history, move).future).toHaveLength(0);
    expect(undo(emptyHistory)).toBeNull();
    expect(redo(emptyHistory)).toBeNull();
  });

  it("deshacer quitar es volver a poner", () => {
    const h = record(emptyHistory, { type: "remove", nodes: [], edges: [] });
    expect(undo(h)!.apply.type).toBe("add");
  });
});

describe("plantillas", () => {
  it("cada una tiene vínculos con nombre", () => {
    expect(TEMPLATE_IDS).toEqual(["familia", "organizacion", "militar", "corte", "blanco"]);
    for (const t of TEMPLATE_IDS)
      for (const r of relationsOf(t))
        expect(edgeText({ id: "e", from: "a", to: "b", type: r.id }, t)).toBeTruthy();
  });

  it("el texto propio gana al nombre del tipo", () => {
    const edge = { id: "e", from: "a", to: "b", type: "hijo", label: "Ahijado" };
    expect(edgeText(edge, "familia")).toBe("Ahijado");
    expect(edgeText({ id: "e", from: "a", to: "b" })).toBe("");
  });
});

describe("ordenar solo", () => {
  const node = (id: string, x = 0, y = 0): LayoutNode => ({ id, x, y, w: 160, h: 60 });
  const edge = (from: string, to: string, type = "hijo"): SurfaceEdge => ({
    id: `${from}-${to}`,
    from,
    to,
    type,
  });
  const run = (nodes: LayoutNode[], edges: SurfaceEdge[]) => {
    const moves = tidyTree(nodes, edges, "familia");
    const rects = new Map(moves.map((m) => [m.id, { ...m, w: 160, h: 60 }]));
    expect(rects.size).toBe(nodes.length);
    const list = [...rects.values()];
    list.forEach((a, i) =>
      list.slice(i + 1).forEach((b) => expect(rectsOverlap(a, b)).toBe(false)),
    );
    return rects;
  };

  it("pone padres arriba, parejas a la par y admite varios padres", () => {
    const r = run(
      ["m", "p", "h1", "h2", "n"].map((id) => node(id)),
      [
        edge("m", "p", "pareja"),
        edge("m", "h1"),
        edge("p", "h1"),
        edge("m", "h2"),
        edge("h1", "n"),
      ],
    );
    expect(r.get("m")!.y).toBe(r.get("p")!.y);
    expect(r.get("h1")!.y).toBeGreaterThan(r.get("m")!.y);
    expect(r.get("h2")!.y).toBe(r.get("h1")!.y);
    expect(r.get("n")!.y).toBeGreaterThan(r.get("h1")!.y);
  });

  it("tolera ciclos, lazos sobre sí misma y conexiones a tarjetas que no están", () => {
    const r = run(
      ["a", "b", "c"].map((id) => node(id)),
      [edge("a", "b"), edge("b", "c"), edge("c", "a"), edge("a", "a"), edge("a", "zzz")],
    );
    expect(new Set([...r.values()].map((n) => n.y)).size).toBe(3);
  });

  it("acomoda 150 tarjetas sin pisarse, y repetirlo no las corre", () => {
    const nodes = Array.from({ length: 150 }, (_, i) => node(`n${i}`, i % 7, i % 3));
    const edges = Array.from({ length: 70 }, (_, i) => edge(`n${i}`, `n${i + 1}`));
    run(nodes, edges);
    const once = tidyTree(nodes, edges, "familia");
    const again = tidyTree(
      once.map((m) => ({ ...m, w: 160, h: 60 })),
      edges,
      "familia",
    );
    const sorted = (l: typeof once) => [...l].sort((a, b) => a.id.localeCompare(b.id));
    expect(sorted(again)).toEqual(sorted(once));
  });

  it("parte en renglones un grupo enorme a la misma altura", () => {
    const nodes = Array.from({ length: 40 }, (_, i) => node(`n${i}`, i * 10));
    const edges = nodes.slice(1).map((n) => edge("n0", n.id, "hermano"));
    const r = run(nodes, edges);
    expect(new Set([...r.values()].map((n) => n.y)).size).toBe(4);
  });

  it("sin nada no hace nada", () => {
    expect(tidyTree([], [])).toEqual([]);
  });
});

describe("tarjetas soltadas", () => {
  it("acepta solo direcciones de un mundo", () => {
    expect(isCardAddress("/w/costa/abc-el-faro")).toBe(true);
    for (const bad of ["", "https://x.com/w/a/b", "//w/a/b", "/w/a", "/w/a/../b", "/panel/x"])
      expect(isCardAddress(bad)).toBe(false);
  });

  it("los ids nuevos son uuid", () => {
    expect(newId()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
