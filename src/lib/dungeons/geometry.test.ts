import { describe, expect, it } from "vitest";
import {
  doorCells,
  doorIsValid,
  insideGrid,
  nearestEdge,
  normalizeRect,
  rectsOverlap,
  roomAt,
  summarizePins,
  wallSegments,
} from "./geometry";

describe("normalizeRect", () => {
  it("arma el rectángulo entre dos esquinas, incluidas", () => {
    expect(normalizeRect({ x: 3, y: 5 }, { x: 1, y: 5 })).toEqual({ x: 1, y: 5, w: 3, h: 1 });
  });
  it("da lo mismo en cualquier orden de esquinas", () => {
    expect(normalizeRect({ x: 4, y: 4 }, { x: 2, y: 1 })).toEqual({ x: 2, y: 1, w: 3, h: 4 });
  });
});

describe("rectsOverlap", () => {
  it("detecta la superposición", () => {
    expect(rectsOverlap({ x: 0, y: 0, w: 2, h: 2 }, { x: 1, y: 1, w: 2, h: 2 })).toBe(true);
  });
  it("las salas pegadas no se superponen", () => {
    expect(rectsOverlap({ x: 0, y: 0, w: 2, h: 2 }, { x: 2, y: 0, w: 2, h: 2 })).toBe(false);
  });
});

describe("insideGrid", () => {
  it("rechaza lo que se pasa del borde", () => {
    expect(insideGrid({ x: 58, y: 0, w: 3, h: 1 }, 60, 60)).toBe(false);
  });
  it("acepta lo que justo entra", () => {
    expect(insideGrid({ x: 58, y: 0, w: 2, h: 1 }, 60, 60)).toBe(true);
  });
  it("rechaza coordenadas negativas", () => {
    expect(insideGrid({ x: -1, y: 0, w: 2, h: 1 }, 60, 60)).toBe(false);
  });
});

describe("roomAt", () => {
  const rooms = [
    { x: 0, y: 0, w: 2, h: 2 },
    { x: 2, y: 0, w: 2, h: 2 },
  ];
  it("devuelve el índice de la sala que contiene la casilla", () => {
    expect(roomAt(rooms, 1, 1)).toBe(0);
    expect(roomAt(rooms, 2, 0)).toBe(1);
  });
  it("devuelve -1 si la casilla está vacía", () => {
    expect(roomAt(rooms, 5, 5)).toBe(-1);
  });
});

describe("doorCells", () => {
  it("una puerta n separa la casilla de arriba de la propia", () => {
    expect(doorCells({ x: 2, y: 3, side: "n" })).toEqual([
      { x: 2, y: 2 },
      { x: 2, y: 3 },
    ]);
  });
  it("una puerta w separa la casilla de la izquierda de la propia", () => {
    expect(doorCells({ x: 2, y: 3, side: "w" })).toEqual([
      { x: 1, y: 3 },
      { x: 2, y: 3 },
    ]);
  });
});

describe("doorIsValid", () => {
  const rooms = [
    { x: 0, y: 0, w: 2, h: 2 },
    { x: 2, y: 0, w: 2, h: 2 },
  ];
  it("vale entre dos salas pegadas", () => {
    expect(doorIsValid({ x: 2, y: 1, side: "w" }, rooms)).toBe(true);
  });
  it("no vale si las dos casillas son de la misma sala", () => {
    expect(doorIsValid({ x: 1, y: 1, side: "w" }, rooms)).toBe(false);
  });
  it("no vale si una de las casillas está vacía", () => {
    expect(doorIsValid({ x: 0, y: 2, side: "n" }, rooms)).toBe(false);
    expect(doorIsValid({ x: 0, y: 0, side: "n" }, rooms)).toBe(false);
  });
});

describe("nearestEdge", () => {
  it("elige el borde de arriba de la casilla", () => {
    expect(nearestEdge(2.5, 3.05)).toEqual({ x: 2, y: 3, side: "n" });
  });
  it("elige el borde izquierdo de la casilla", () => {
    expect(nearestEdge(2.02, 3.5)).toEqual({ x: 2, y: 3, side: "w" });
  });
  it("el borde de abajo es el n de la casilla siguiente", () => {
    expect(nearestEdge(2.5, 3.95)).toEqual({ x: 2, y: 4, side: "n" });
  });
  it("el borde derecho es el w de la casilla siguiente", () => {
    expect(nearestEdge(2.97, 3.5)).toEqual({ x: 3, y: 3, side: "w" });
  });
});

describe("wallSegments", () => {
  it("una sala de 2x1 tiene 6 segmentos unitarios", () => {
    const segs = wallSegments([{ x: 0, y: 0, w: 2, h: 1, roomType: "chamber" }]);
    expect(segs).toHaveLength(6);
    for (const s of segs) {
      expect(Math.abs(s.x2 - s.x1) + Math.abs(s.y2 - s.y1)).toBe(1);
    }
  });
  it("dos pasillos pegados no llevan el borde compartido", () => {
    const segs = wallSegments([
      { x: 0, y: 0, w: 1, h: 1, roomType: "corridor" },
      { x: 1, y: 0, w: 1, h: 1, roomType: "corridor" },
    ]);
    expect(segs).toHaveLength(6);
    expect(segs.some((s) => s.x1 === 1 && s.x2 === 1)).toBe(false);
  });
  it("un pasillo pegado a una cámara lleva el borde compartido una sola vez", () => {
    const segs = wallSegments([
      { x: 0, y: 0, w: 1, h: 1, roomType: "corridor" },
      { x: 1, y: 0, w: 1, h: 1, roomType: "chamber" },
    ]);
    expect(segs).toHaveLength(7);
    expect(segs.filter((s) => s.x1 === 1 && s.x2 === 1)).toHaveLength(1);
  });
});

describe("summarizePins", () => {
  it("suma cantidades por tipo en el orden de PIN_KINDS y omite los que suman 0", () => {
    expect(
      summarizePins([
        { kind: "loot", quantity: 2 },
        { kind: "enemy", quantity: 3 },
        { kind: "loot", quantity: 1 },
      ]),
    ).toEqual([
      { kind: "enemy", total: 3 },
      { kind: "loot", total: 3 },
    ]);
  });
  it("sin pines no hay resumen", () => {
    expect(summarizePins([])).toEqual([]);
  });
});
