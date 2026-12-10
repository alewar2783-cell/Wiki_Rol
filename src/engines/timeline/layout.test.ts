import { describe, expect, it } from "vitest";
import { layoutLane, type Placed, type Span } from ".";

const s = { fromDay: 0, daysPerPixel: 1 };
const span = (id: string, from: number, to = from): Span => ({ id, from, to });
const count = (placed: Placed[]) =>
  placed.reduce((sum, item) => sum + (item.kind === "event" ? 1 : item.ids.length), 0);

describe("layoutLane", () => {
  it("pone en filas distintas los eventos pisados", () => {
    expect(layoutLane([span("b", 10, 200), span("a", 0, 199)], s, 800)).toEqual([
      { kind: "event", id: "a", row: 0, x: 0, width: 200 },
      { kind: "event", id: "b", row: 1, x: 10, width: 191 },
    ]);
  });

  it("mide al menos 12 px y reserva 120 para el título", () => {
    expect(layoutLane([span("a", 0), span("b", 119), span("c", 120)], s, 800)).toEqual([
      { kind: "event", id: "a", row: 0, x: 0, width: 12 },
      { kind: "event", id: "b", row: 1, x: 119, width: 12 },
      { kind: "event", id: "c", row: 0, x: 120, width: 12 },
    ]);
  });

  it("agrupa lo que no entra en tres filas", () => {
    const placed = layoutLane(
      [span("a", 0), span("b", 1), span("c", 2), span("d", 3, 40), span("e", 4)],
      s,
      800,
    );
    expect(placed).toHaveLength(3);
    expect(placed[0]).toEqual({
      kind: "cluster",
      ids: ["a", "d", "e"],
      row: 0,
      x: 0,
      width: 41,
      from: 0,
      to: 40,
    });
  });

  it("con 2000 eventos muy alejados devuelve pocos elementos sin perder ninguno", () => {
    const far = { fromDay: 0, daysPerPixel: 4000 };
    const spans = Array.from({ length: 2000 }, (_, i) => span(`e${i}`, i * 1600));
    const placed = layoutLane(spans, far, 800);
    expect(placed.length).toBeLessThan(50);
    expect(count(placed)).toBe(2000);
    expect(placed.every((item) => item.row < 3)).toBe(true);
  });

  it("solo devuelve lo que toca la pantalla y una a cada lado", () => {
    const placed = layoutLane(
      [span("lejos", -2000), span("antes", -500), span("ahora", 0), span("despues", 2000)],
      s,
      800,
    );
    expect(placed.map((item) => item.kind === "event" && item.id)).toEqual(["antes", "ahora"]);
    expect(layoutLane([span("largo", -5000, 5000)], s, 800)).toHaveLength(1);
  });

  it("ordena igual los que empiezan juntos y acepta días negativos", () => {
    const placed = layoutLane([span("b", -50), span("a", -50)], s, 800);
    expect(placed).toEqual([
      { kind: "event", id: "a", row: 0, x: -50, width: 12 },
      { kind: "event", id: "b", row: 1, x: -50, width: 12 },
    ]);
  });
});
