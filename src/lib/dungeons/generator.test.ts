import { describe, expect, it } from "vitest";
import { generateFloor } from "./generator";
import { doorIsValid, insideGrid, rectsOverlap, roomAt } from "./geometry";
import { MAX_DOORS, MAX_ROOMS } from "./limits";

type Result = ReturnType<typeof generateFloor>;

function doorKey(x: number, y: number, side: "n" | "w") {
  return `${x},${y},${side}`;
}

/** Borde entre dos casillas vecinas, con la convención de las puertas. */
function borderKey(a: { x: number; y: number }, b: { x: number; y: number }) {
  if (b.x === a.x + 1) return doorKey(b.x, b.y, "w");
  if (b.x === a.x - 1) return doorKey(a.x, a.y, "w");
  if (b.y === a.y + 1) return doorKey(b.x, b.y, "n");
  return doorKey(a.x, a.y, "n");
}

/** Recorre casillas ocupadas desde la entrada y devuelve los índices de sala alcanzados. */
function reachableRooms(res: Result): Set<number> {
  const doors = new Set(res.doors.map((d) => doorKey(d.x, d.y, d.side)));
  const start = res.rooms.findIndex((r) => r.roomType === "entrance");
  const first = res.rooms[start]!;
  const seenCells = new Set<string>([`${first.x},${first.y}`]);
  const queue = [{ x: first.x, y: first.y }];
  const reached = new Set<number>([start]);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const ci = roomAt(res.rooms, cur.x, cur.y);
    const steps: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dy] of steps) {
      const next = { x: cur.x + dx, y: cur.y + dy };
      const ni = roomAt(res.rooms, next.x, next.y);
      if (ni === -1) continue;
      const k = `${next.x},${next.y}`;
      if (seenCells.has(k)) continue;
      const bothCorridors =
        res.rooms[ci]!.roomType === "corridor" && res.rooms[ni]!.roomType === "corridor";
      if (ni !== ci && !bothCorridors && !doors.has(borderKey(cur, next))) continue;
      seenCells.add(k);
      reached.add(ni);
      queue.push(next);
    }
  }
  return reached;
}

function expectValid(res: Result, cols: number, rows: number) {
  expect(res.rooms.length).toBeLessThanOrEqual(MAX_ROOMS);
  expect(res.doors.length).toBeLessThanOrEqual(MAX_DOORS);
  res.rooms.forEach((r, i) => {
    expect(insideGrid(r, cols, rows)).toBe(true);
    for (let j = i + 1; j < res.rooms.length; j++) {
      expect(rectsOverlap(r, res.rooms[j]!)).toBe(false);
    }
  });
  for (const d of res.doors) {
    expect(doorIsValid(d, res.rooms)).toBe(true);
    expect(d.kind).toBe("normal");
  }
  const keys = res.doors.map((d) => doorKey(d.x, d.y, d.side));
  expect(new Set(keys).size).toBe(keys.length);
  expect(res.rooms.filter((r) => r.roomType === "entrance")).toHaveLength(1);
  const nonCorridor = res.rooms.filter((r) => r.roomType !== "corridor");
  expect(res.placed).toBe(nonCorridor.length);
  if (res.placed >= 2) {
    expect(res.rooms.filter((r) => r.roomType === "boss")).toHaveLength(1);
  }
  const reached = reachableRooms(res);
  res.rooms.forEach((r, i) => {
    if (r.roomType !== "corridor") expect(reached.has(i)).toBe(true);
  });
}

describe("generateFloor", () => {
  it("misma entrada, mismo resultado", () => {
    const input = { cols: 30, rows: 20, roomCount: 8, seed: 42 };
    expect(generateFloor(input)).toEqual(generateFloor(input));
  });

  it("semillas distintas dan resultados distintos", () => {
    const a = generateFloor({ cols: 30, rows: 20, roomCount: 8, seed: 1 });
    const b = generateFloor({ cols: 30, rows: 20, roomCount: 8, seed: 2 });
    expect(a).not.toEqual(b);
  });

  it("las semillas 1 a 200 dan pisos válidos y conectados", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const res = generateFloor({ cols: 30, rows: 20, roomCount: 8, seed });
      expect(res.placed).toBeGreaterThanOrEqual(1);
      expect(res.placed).toBeLessThanOrEqual(8);
      expectValid(res, 30, 20);
    }
  });

  it("nombra las salas Sala 1..n y deja los pasillos sin nombre", () => {
    const res = generateFloor({ cols: 30, rows: 20, roomCount: 8, seed: 7 });
    const names = res.rooms.filter((r) => r.roomType !== "corridor").map((r) => r.name);
    expect(names).toEqual(names.map((_, i) => `Sala ${i + 1}`));
    for (const r of res.rooms.filter((r) => r.roomType === "corridor")) expect(r.name).toBe("");
  });

  it("una grilla de 3x3 con muchas salas termina con al menos una", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const res = generateFloor({ cols: 3, rows: 3, roomCount: 30, seed });
      expect(res.placed).toBeGreaterThanOrEqual(1);
      expectValid(res, 3, 3);
    }
  });

  it("una grilla de 1x1 da una sola sala entrada sin puertas", () => {
    const res = generateFloor({ cols: 1, rows: 1, roomCount: 5, seed: 3 });
    expect(res.rooms).toEqual([{ x: 0, y: 0, w: 1, h: 1, name: "Sala 1", roomType: "entrance" }]);
    expect(res.doors).toEqual([]);
    expect(res.placed).toBe(1);
  });

  it("respeta MAX_ROOMS y MAX_DOORS aun pidiendo muchísimas salas", () => {
    for (let seed = 1; seed <= 5; seed++) {
      const res = generateFloor({ cols: 60, rows: 60, roomCount: 1000, seed });
      expect(res.rooms.length).toBeLessThanOrEqual(MAX_ROOMS);
      expect(res.doors.length).toBeLessThanOrEqual(MAX_DOORS);
      expectValid(res, 60, 60);
    }
  });
});
