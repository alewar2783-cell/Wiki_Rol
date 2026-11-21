import { describe, expect, it } from "vitest";
import type { PlayerPin, PlayerRoom, PlayerToken } from "@/lib/dungeons/player-types";
import {
  fitCellLocal,
  hasVisibleCell,
  loosePins,
  partyAnchor,
  pinKindOf,
  pinsInRoom,
  roomFlags,
  roomLabelSpot,
  sortRoomsForPanel,
  tokenLayerOf,
  visibleFlags,
} from "./player-calc";

const room = (id: string, x: number, y: number, w: number, h: number): PlayerRoom => ({
  id,
  x,
  y,
  w,
  h,
  name: id,
  roomType: "chamber",
  light: "lit",
  readAloud: "",
});

const pin = (id: string, x: number | null, y: number | null, extra: Partial<PlayerPin> = {}) => ({
  id,
  x,
  y,
  pinType: "loot",
  label: "",
  quantity: null,
  resolved: false,
  ...extra,
});

describe("visibleFlags / hasVisibleCell", () => {
  it("convierte el texto de casillas en banderas (fila mayor primero)", () => {
    expect(visibleFlags("0110", 2, 2)).toEqual([false, true, true, false]);
  });

  it("un texto corto o con símbolos raros no dibuja casillas de más: solo el '1' cuenta", () => {
    expect(visibleFlags("1", 2, 2)).toEqual([true, false, false, false]);
    expect(visibleFlags("12x1", 2, 2)).toEqual([true, false, false, true]);
    expect(visibleFlags("", 0, 0)).toEqual([]);
  });

  it("hasVisibleCell: sin ningún '1' no hay nada que mostrar", () => {
    expect(hasVisibleCell("0000")).toBe(false);
    expect(hasVisibleCell("")).toBe(false);
    expect(hasVisibleCell("0010")).toBe(true);
  });
});

describe("sortRoomsForPanel", () => {
  it("pone primero la sala del grupo y el resto en orden de lectura (arriba a abajo, izquierda a derecha)", () => {
    const rooms = [
      room("c", 5, 5, 2, 2),
      room("a", 0, 0, 2, 2),
      room("p", 9, 9, 2, 2),
      room("b", 4, 0, 2, 2),
    ];
    expect(sortRoomsForPanel(rooms, "p").map((r) => r.id)).toEqual(["p", "a", "b", "c"]);
    expect(sortRoomsForPanel(rooms, null).map((r) => r.id)).toEqual(["a", "b", "c", "p"]);
  });

  it("no cambia la lista original", () => {
    const rooms = [room("b", 5, 0, 1, 1), room("a", 0, 0, 1, 1)];
    sortRoomsForPanel(rooms, null);
    expect(rooms.map((r) => r.id)).toEqual(["b", "a"]);
  });
});

describe("roomFlags: las casillas visibles que están dentro de una sala", () => {
  it("recorta la sala a lo visible (un pincel «tapar» deja un hueco)", () => {
    // 4x2: la sala ocupa las columnas 1..2 de las dos filas; la casilla (2,1) está tapada
    const flags = visibleFlags("11111101", 4, 2);
    expect(roomFlags(room("r", 1, 0, 2, 2), flags, 4, 2)).toEqual([
      false,
      true,
      true,
      false,
      false,
      true,
      false,
      false,
    ]);
  });

  it("una sala que se sale del piso no rompe nada", () => {
    const flags = visibleFlags("11", 2, 1);
    expect(roomFlags(room("r", 1, 0, 5, 5), flags, 2, 1)).toEqual([false, true]);
  });
});

describe("roomLabelSpot: dónde poner el nombre de la sala", () => {
  it("la primera casilla visible de la sala y cuántas seguidas hay en esa fila", () => {
    const flags = visibleFlags("0000011000", 5, 2);
    expect(roomLabelSpot(room("r", 0, 0, 5, 2), flags, 5, 2)).toEqual({ col: 0, row: 1, len: 2 });
  });

  it("sin ninguna casilla visible no hay dónde ponerlo", () => {
    expect(roomLabelSpot(room("r", 0, 0, 2, 2), visibleFlags("0000", 2, 2), 2, 2)).toBeNull();
  });

  it("el largo no se pasa de la sala", () => {
    const flags = visibleFlags("1111", 4, 1);
    expect(roomLabelSpot(room("r", 1, 0, 2, 1), flags, 4, 1)).toEqual({ col: 1, row: 0, len: 2 });
  });
});

describe("partyAnchor: dónde dibujar la ficha del grupo", () => {
  it("el centro de la sala si es visible", () => {
    const flags = visibleFlags("111111111", 3, 3);
    expect(partyAnchor(room("r", 0, 0, 3, 3), flags, 3, 3)).toEqual({ col: 1, row: 1 });
  });

  it("si el centro está tapado, la casilla visible más cercana a él", () => {
    const flags = visibleFlags("111101111", 3, 3);
    const spot = partyAnchor(room("r", 0, 0, 3, 3), flags, 3, 3);
    expect(spot).not.toEqual({ col: 1, row: 1 });
    expect(flags[(spot?.row ?? 0) * 3 + (spot?.col ?? 0)]).toBe(true);
  });

  it("sin casillas visibles en la sala no hay ficha", () => {
    expect(partyAnchor(room("r", 0, 0, 2, 2), visibleFlags("0000", 2, 2), 2, 2)).toBeNull();
  });
});

describe("pines", () => {
  it("pinsInRoom: los pines con lugar que caen dentro de la sala", () => {
    const r = room("r", 2, 2, 3, 2);
    const pins = [pin("in", 3, 3), pin("out", 0, 0), pin("edge", 5, 3), pin("loose", null, null)];
    expect(pinsInRoom(r, pins).map((p) => p.id)).toEqual(["in"]);
  });

  it("loosePins: los pines sin lugar fijo", () => {
    expect(loosePins([pin("a", 1, 1), pin("b", null, null)]).map((p) => p.id)).toEqual(["b"]);
  });

  it("pinKindOf: un tipo desconocido cae en «objeto» en vez de romper el dibujo", () => {
    expect(pinKindOf("enemy")).toBe("enemy");
    expect(pinKindOf("<script>")).toBe("object");
  });
});

describe("fitCellLocal: zoom automático «ajustar»", () => {
  it("el lado entero que entra en el contenedor, limitado por el lado más justo", () => {
    expect(fitCellLocal(400, 1000, 10, 10)).toBe(40);
    expect(fitCellLocal(1000, 300, 10, 10)).toBe(30);
  });

  it("respeta un mínimo (se desplaza) y un máximo (no se agranda sin límite)", () => {
    expect(fitCellLocal(50, 50, 60, 60)).toBe(8);
    expect(fitCellLocal(5000, 5000, 2, 2)).toBe(96);
  });

  it("sin medidas válidas devuelve un valor razonable", () => {
    expect(fitCellLocal(0, 0, 10, 10)).toBe(28);
    expect(fitCellLocal(400, 400, 0, 0)).toBe(28);
    expect(fitCellLocal(Number.NaN, 400, 10, 10)).toBe(28);
  });
});

describe("tokenLayerOf", () => {
  const token = (id: string, col: number, row: number, colorIndex: number): PlayerToken => ({
    id,
    label: `Ficha ${id}`,
    col,
    row,
    colorIndex,
  });

  it("las fichas en orden estable, con el color de su orden", () => {
    const layer = tokenLayerOf([token("b", 1, 1, 1), token("a", 0, 0, 0)], "f1");
    expect(layer.items.map((t) => t.id)).toEqual(["a", "b"]);
    const [a, b] = layer.items;
    expect(layer.colors[a?.participationId ?? ""]).toBe("var(--wiki-link)");
    expect(layer.colors[b?.participationId ?? ""]).toBe("var(--wiki-success)");
    expect(layer.items.every((t) => t.floorId === "f1")).toBe(true);
  });

  it("dos fichas en la misma casilla se apilan con corrimiento", () => {
    const layer = tokenLayerOf([token("a", 2, 2, 0), token("b", 2, 2, 1)], "f1");
    expect(layer.offsets["a"]).toEqual({ dx: 0, dy: 0 });
    expect(layer.offsets["b"]).not.toEqual({ dx: 0, dy: 0 });
  });

  it("sin manejadores: solo se mira", () => {
    expect(tokenLayerOf([], "f1").onPointerDown).toBeUndefined();
  });
});
