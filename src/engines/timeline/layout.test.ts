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

  it("agrupa lo que no entra en tres filas, con ancho fijo", () => {
    const placed = layoutLane(
      [span("a", 0), span("b", 1), span("c", 2), span("d", 3, 100), span("e", 4)],
      s,
      800,
    );
    expect(placed).toHaveLength(3);
    expect(placed[2]).toEqual({
      kind: "cluster",
      ids: ["c", "d", "e"],
      row: 2,
      x: 2,
      width: 120,
      from: 2,
      to: 100,
    });
  });

  it("un evento largo no se agrupa y se ve aunque haya empezado lejos", () => {
    const spans = [span("a", 0), span("b", 1), span("c", 2), span("d", 3, 4000)];
    expect(layoutLane(spans, { fromDay: 2000, daysPerPixel: 1 }, 800)).toEqual([
      { kind: "event", id: "d", row: 3, x: -1997, width: 3998 },
    ]);
  });

  it("si las barras largas ocupan las tres filas, el grupo va a la fila siguiente", () => {
    const placed = layoutLane(
      [span("a", 0, 999), span("b", 1, 999), span("c", 2, 999), span("d", 500), span("e", 501)],
      s,
      800,
    );
    expect(placed).toHaveLength(4);
    expect(placed[3]).toMatchObject({ kind: "cluster", ids: ["d", "e"], row: 3, x: 500 });
  });

  it("nada se pisa dentro de una fila, con cualquier desplazamiento", () => {
    const cases: Span[][] = [
      [span("a", 0, 999), span("b", 1, 999), span("c", 2, 999), span("d", 500), span("e", 501)],
      [span("a", 0), span("b", 1), span("c", 2), span("d", 3, 4000), span("e", 4), span("f", 130)],
      Array.from({ length: 200 }, (_, i) => span(`e${i}`, i * 37, i * 37 + (i % 7) * 90)),
      Array.from({ length: 200 }, (_, i) => span(`e${i}`, i * 5, i * 5 + (i % 11 ? 3 : 700))),
    ];
    for (const spans of cases) {
      for (const daysPerPixel of [0.1, 1, 3.7, 50]) {
        for (const fromDay of [0, -1234.567, 333.3, 2000]) {
          const placed = layoutLane(spans, { fromDay, daysPerPixel }, 1e9);
          expect(count(placed)).toBe(spans.length);
          const right = new Map<number, number>();
          for (const item of [...placed].sort((a, b) => a.x - b.x)) {
            expect(item.x).toBeGreaterThanOrEqual((right.get(item.row) ?? -Infinity) - 1e-6);
            right.set(item.row, item.x + item.width);
          }
        }
      }
    }
  });

  describe("con 2000 duraciones encadenadas", () => {
    const chained = Array.from({ length: 2000 }, (_, i) => span(`e${i}`, i * 100, i * 100 + 449));

    it("al acercar salen eventos sueltos", () => {
      const placed = layoutLane(chained, { fromDay: 50_000, daysPerPixel: 1 / 80 }, 800);
      expect(placed.length).toBeGreaterThan(0);
      expect(placed.every((item) => item.kind === "event")).toBe(true);
    });

    it.each([2, 10, 100, 4000])("a %i días por píxel los grupos están acotados", (dpp) => {
      const placed = layoutLane(chained, { fromDay: 0, daysPerPixel: dpp }, 800);
      for (const item of placed) {
        if (item.kind !== "cluster") continue;
        expect(item.width).toBe(120);
        for (const id of item.ids) {
          expect(Number(id.slice(1)) * 100 - item.from).toBeLessThan(120 * dpp);
        }
      }
    });
  });

  it("las filas no cambian al desplazarse", () => {
    const spans = Array.from({ length: 300 }, (_, i) => span(`e${i}`, i * 12));
    const rows = (fromDay: number) =>
      layoutLane(spans, { fromDay, daysPerPixel: 0.1 }, 1e9).map((item) => item.row);
    for (const fromDay of [0, 0.1, -1234.567, 7.3, 1e6 / 3]) {
      expect(rows(fromDay)).toEqual(Array(300).fill(0));
    }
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
