import { describe, expect, it } from "vitest";
import {
  canPlace,
  cellFromPoint,
  decideCommit,
  doorEdgeAt,
  dragToRect,
  findDoor,
  moveRect,
  pinCellAt,
  resizeRect,
} from "./editor";

describe("cellFromPoint", () => {
  it("convierte píxeles en la casilla que los contiene", () => {
    expect(cellFromPoint(57, 29, 28)).toEqual({ x: 2, y: 1 });
    expect(cellFromPoint(0, 0, 28)).toEqual({ x: 0, y: 0 });
    expect(cellFromPoint(27.9, 28, 28)).toEqual({ x: 0, y: 1 });
  });
});

describe("dragToRect", () => {
  it("arma el rectángulo entre dos casillas, en cualquier dirección", () => {
    expect(dragToRect({ x: 2, y: 3 }, { x: 4, y: 4 }, 20, 15)).toEqual({ x: 2, y: 3, w: 3, h: 2 });
    expect(dragToRect({ x: 4, y: 4 }, { x: 2, y: 3 }, 20, 15)).toEqual({ x: 2, y: 3, w: 3, h: 2 });
  });

  it("recorta el arrastre que sale de la grilla", () => {
    expect(dragToRect({ x: 8, y: 6 }, { x: 15, y: 12 }, 10, 8)).toEqual({ x: 8, y: 6, w: 2, h: 2 });
    expect(dragToRect({ x: 2, y: 2 }, { x: -5, y: -3 }, 10, 8)).toEqual({ x: 0, y: 0, w: 3, h: 3 });
  });
});

describe("moveRect", () => {
  const room = { x: 3, y: 2, w: 4, h: 3 };

  it("mueve la sala por el desplazamiento", () => {
    expect(moveRect(room, { x: 2, y: 1 }, 20, 15)).toEqual({ x: 5, y: 3, w: 4, h: 3 });
  });

  it("no la deja pasar de los bordes", () => {
    expect(moveRect(room, { x: -10, y: -10 }, 20, 15)).toEqual({ x: 0, y: 0, w: 4, h: 3 });
    expect(moveRect(room, { x: 100, y: 100 }, 20, 15)).toEqual({ x: 16, y: 12, w: 4, h: 3 });
  });
});

describe("resizeRect", () => {
  const room = { x: 3, y: 2, w: 4, h: 3 };

  it("lleva la esquina inferior derecha a la casilla dada", () => {
    expect(resizeRect(room, { x: 8, y: 6 })).toEqual({ x: 3, y: 2, w: 6, h: 5 });
  });

  it("nunca baja de 1×1", () => {
    expect(resizeRect(room, { x: 0, y: 0 })).toEqual({ x: 3, y: 2, w: 1, h: 1 });
    expect(resizeRect(room, { x: 3, y: 2 })).toEqual({ x: 3, y: 2, w: 1, h: 1 });
  });
});

describe("canPlace", () => {
  const others = [{ x: 2, y: 2, w: 3, h: 3 }];

  it("es falso al superponerse con otra sala", () => {
    expect(canPlace({ x: 4, y: 4, w: 2, h: 2 }, others, 20, 15)).toBe(false);
  });

  it("es falso al salirse de la grilla", () => {
    expect(canPlace({ x: 9, y: 0, w: 2, h: 1 }, others, 10, 10)).toBe(false);
    expect(canPlace({ x: -1, y: 0, w: 2, h: 1 }, others, 10, 10)).toBe(false);
  });

  it("es verdadero al quedar pegada o lejos", () => {
    expect(canPlace({ x: 5, y: 2, w: 2, h: 3 }, others, 20, 15)).toBe(true);
    expect(canPlace({ x: 2, y: 5, w: 3, h: 1 }, others, 20, 15)).toBe(true);
    expect(canPlace({ x: 10, y: 10, w: 2, h: 2 }, others, 20, 15)).toBe(true);
  });
});

describe("decideCommit", () => {
  const others = [{ x: 2, y: 2, w: 3, h: 3 }];
  const original = { x: 8, y: 8, w: 2, h: 2 };

  it("rechaza lo que no se puede poner, sea nueva o movida", () => {
    const over = { x: 3, y: 3, w: 2, h: 2 };
    expect(decideCommit(over, null, others, 20, 15)).toBe("reject");
    expect(decideCommit(over, original, others, 20, 15)).toBe("reject");
  });

  it("una sala movida o cambiada de tamaño y válida se cambia", () => {
    expect(decideCommit({ x: 9, y: 8, w: 2, h: 2 }, original, others, 20, 15)).toBe("change");
  });

  it("una sala nueva y válida se crea", () => {
    expect(decideCommit({ x: 10, y: 10, w: 2, h: 2 }, null, others, 20, 15)).toBe("create");
  });

  it("si el rectángulo no cambió no hace nada", () => {
    expect(decideCommit({ ...original }, original, others, 20, 15)).toBe("none");
  });
});

describe("doorEdgeAt", () => {
  // Dos salas pegadas: A en [0,3)×[0,2) y B en [3,5)×[0,2) comparten el borde x = 3
  const rooms = [
    { x: 0, y: 0, w: 3, h: 2 },
    { x: 3, y: 0, w: 2, h: 2 },
  ];

  it("el borde compartido entre dos salas es válido", () => {
    // píxeles con casilla de 10: el punto (31, 5) está pegado al borde vertical x = 3
    expect(doorEdgeAt(31, 5, 10, rooms)).toEqual({ x: 3, y: 0, side: "w" });
    expect(doorEdgeAt(29, 15, 10, rooms)).toEqual({ x: 3, y: 1, side: "w" });
  });

  it("un borde que no une dos salas no se ofrece", () => {
    // borde exterior de la sala A, y borde interno de A
    expect(doorEdgeAt(1, 5, 10, rooms)).toBeNull();
    expect(doorEdgeAt(15, 11, 10, rooms)).toBeNull();
    // fuera de las salas
    expect(doorEdgeAt(100, 100, 10, rooms)).toBeNull();
    // pegado al borde del plano, con coordenadas negativas
    expect(doorEdgeAt(-3, 5, 10, rooms)).toBeNull();
  });

  it("también reconoce el borde horizontal entre salas apiladas", () => {
    const stacked = [
      { x: 0, y: 0, w: 2, h: 2 },
      { x: 0, y: 2, w: 2, h: 2 },
    ];
    expect(doorEdgeAt(5, 19, 10, stacked)).toEqual({ x: 0, y: 2, side: "n" });
  });
});

describe("findDoor", () => {
  const doors = [{ id: "d1", x: 3, y: 0, side: "w" as const }];

  it("encuentra la puerta que ya está en ese borde", () => {
    expect(findDoor(doors, { x: 3, y: 0, side: "w" })?.id).toBe("d1");
  });

  it("distingue el lado y la posición", () => {
    expect(findDoor(doors, { x: 3, y: 0, side: "n" })).toBeNull();
    expect(findDoor(doors, { x: 3, y: 1, side: "w" })).toBeNull();
  });
});

describe("pinCellAt", () => {
  const rooms = [{ id: "r1", x: 2, y: 3, w: 4, h: 3 }];

  it("da la sala y la posición relativa a su esquina", () => {
    expect(pinCellAt(rooms, 2, 3)).toEqual({ roomId: "r1", dx: 0, dy: 0 });
    expect(pinCellAt(rooms, 5, 5)).toEqual({ roomId: "r1", dx: 3, dy: 2 });
  });

  it("fuera de toda sala no hay lugar para un pin", () => {
    expect(pinCellAt(rooms, 1, 3)).toBeNull();
    expect(pinCellAt(rooms, 6, 3)).toBeNull();
    expect(pinCellAt(rooms, 2, 6)).toBeNull();
  });
});
