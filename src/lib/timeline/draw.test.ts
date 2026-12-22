import { describe, expect, it } from "vitest";
import type { ScopeMark } from "./partidas";
import {
  groupName,
  minorTicks,
  placeEras,
  placeEvents,
  placeMarks,
  readableTicks,
  textWidth,
} from "./draw";

const scale = { fromDay: 0, daysPerPixel: 1 };
const event = (id: string, from: number, to = from, title = id) => ({
  event: { id, title, playthroughName: null },
  span: { id, from, to },
});

describe("placeEvents", () => {
  it("cerca del borde corre la pastilla y deja el hilo en su día", () => {
    const [left, right] = placeEvents([event("a", 5), event("b", 795)], scale, 800, 4);
    expect(left).toMatchObject({ x: 5, center: 66 });
    expect(right).toMatchObject({ x: 795, center: 734 });
  });

  it("un tramo que empezó antes se nombra en lo que se ve", () => {
    expect(placeEvents([event("a", -500, 500)], scale, 800, 4)[0]).toMatchObject({ x: 66 });
  });

  it("lo que quedó fuera de la vista no se dibuja", () => {
    expect(placeEvents([event("a", -500), event("b", 1500)], scale, 800, 4)).toEqual([]);
  });

  it("agrupa lo que no entra en las filas", () => {
    const many = ["a", "b", "c", "d"].map((id) => event(id, 400));
    expect(placeEvents(many, scale, 800, 2).map((one) => one.ids)).toEqual([
      ["a"],
      ["b", "c", "d"],
    ]);
  });
});

describe("placeMarks", () => {
  const mark = (key: string, day: number): ScopeMark => ({ key, kind: "today", day, name: key });

  it("los nombres de marcas pegadas nunca comparten fila", () => {
    const placed = placeMarks(
      [mark("a", 400), mark("b", 400), mark("c", 410)],
      () => "hoy · Mesa",
      scale,
      800,
    );
    expect(placed.map((one) => one.row).sort()).toEqual([0, 1, 2]);
    expect(placed.map((one) => one.mark.key).sort()).toEqual(["a", "b", "c"]);
  });

  it("solo las que se ven", () => {
    expect(placeMarks([mark("a", -1), mark("b", 801)], () => "hoy", scale, 800)).toEqual([]);
  });
});

describe("placeEras", () => {
  const labels = ["Gran Guerra", "Era de los Reyes"];
  it("la corta lleva el nombre al lado y la siguiente baja una fila", () => {
    const bands = [
      { x: -20, width: 60, label: labels[0]! },
      { x: 40, width: 2000, label: labels[1]! },
    ];
    expect(placeEras(bands, labels, 800)).toEqual([
      { label: labels[0], left: 0, width: 40, row: 0, short: true, index: 0 },
      { label: labels[1], left: 40, width: 760, row: 1, short: false, index: 1 },
    ]);
  });

  it("las largas comparten fila y lo que no se ve no sale", () => {
    const bands = [
      { x: 0, width: 300, label: labels[0]! },
      { x: 300, width: 400, label: labels[1]! },
      { x: 900, width: 100, label: "Otra" },
    ];
    expect(placeEras(bands, labels, 800).map((one) => one.row)).toEqual([0, 0]);
  });
});

describe("el eje", () => {
  const tick = (x: number, label = "100") => ({ x, label, day: x, major: false });

  it("saltea los números que se pisarían o se saldrían", () => {
    const long = "12 de Brumal";
    const xs = readableTicks(
      [tick(2), tick(60, long), tick(120, long), tick(180, long), tick(795)],
      800,
    );
    expect(xs.map((one) => one.x)).toEqual([60, 180]);
    expect(textWidth(long)).toBeGreaterThan(60);
  });

  it("parte en cinco el lugar entre dos marcas", () => {
    expect(minorTicks([tick(0), tick(100)], 70)).toEqual([20, 40, 60]);
  });
});

it("un grupo se llama como su partida solo si todos son de ella", () => {
  expect(groupName([{ playthroughName: "Lobos" }, { playthroughName: "Lobos" }])).toBe("Lobos");
  expect(groupName([{ playthroughName: "Lobos" }, { playthroughName: null }])).toBeNull();
  expect(groupName([{ playthroughName: null }])).toBeNull();
});
