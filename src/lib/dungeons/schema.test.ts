import { describe, expect, it } from "vitest";
import {
  doorInput,
  dungeonInput,
  floorInput,
  generateInput,
  generateRoomInput,
  pinInput,
  roomInput,
  roomRectInput,
} from "./schema";

const uuid = "b2f1b0c4-5c1e-4a43-8a1d-3f2c6a9d1e77";

describe("roomRectInput", () => {
  const ok = { x: 0, y: 0, w: 1, h: 1 };
  it("acepta un rectángulo válido", () => {
    expect(roomRectInput.safeParse(ok).success).toBe(true);
  });
  it("rechaza w 0, x negativa, x decimal y w 61", () => {
    expect(roomRectInput.safeParse({ ...ok, w: 0 }).success).toBe(false);
    expect(roomRectInput.safeParse({ ...ok, x: -1 }).success).toBe(false);
    expect(roomRectInput.safeParse({ ...ok, x: 1.5 }).success).toBe(false);
    expect(roomRectInput.safeParse({ ...ok, w: 61 }).success).toBe(false);
  });
});

describe("pinInput", () => {
  const ok = {
    dx: 1,
    dy: 2,
    kind: "enemy",
    label: "Goblin",
    quantity: 3,
    notes: "",
    target_page_id: null,
    target_floor_id: null,
  };
  it("acepta un pin válido y uno sin posición", () => {
    expect(pinInput.safeParse(ok).success).toBe(true);
    expect(pinInput.safeParse({ ...ok, dx: null, dy: null }).success).toBe(true);
  });
  it("rechaza dx sin dy", () => {
    expect(pinInput.safeParse({ ...ok, dy: null }).success).toBe(false);
  });
  it("rechaza cantidades fuera de 1–999", () => {
    expect(pinInput.safeParse({ ...ok, quantity: 0 }).success).toBe(false);
    expect(pinInput.safeParse({ ...ok, quantity: 1000 }).success).toBe(false);
  });
  it("rechaza etiqueta de 81 letras y tipo desconocido", () => {
    expect(pinInput.safeParse({ ...ok, label: "a".repeat(81) }).success).toBe(false);
    expect(pinInput.safeParse({ ...ok, kind: "dragon" }).success).toBe(false);
  });
  it("player_visible es opcional y booleano", () => {
    expect(pinInput.safeParse(ok).success).toBe(true);
    expect(pinInput.safeParse({ ...ok, player_visible: true }).success).toBe(true);
    expect(pinInput.safeParse({ ...ok, player_visible: false }).success).toBe(true);
    expect(pinInput.safeParse({ ...ok, player_visible: "si" }).success).toBe(false);
    expect("player_visible" in pinInput.parse(ok)).toBe(false);
  });
  it("solo una escalera puede apuntar a un piso", () => {
    expect(pinInput.safeParse({ ...ok, target_floor_id: uuid }).success).toBe(false);
    expect(pinInput.safeParse({ ...ok, kind: "stairs", target_floor_id: uuid }).success).toBe(true);
  });
});

describe("doorInput", () => {
  it("rechaza side s", () => {
    expect(doorInput.safeParse({ x: 1, y: 1, side: "s", kind: "normal" }).success).toBe(false);
  });
  it("acepta una puerta válida", () => {
    expect(doorInput.safeParse({ x: 1, y: 1, side: "w", kind: "locked" }).success).toBe(true);
  });
});

describe("generateInput", () => {
  it("rechaza roomCount 2 y 31", () => {
    expect(generateInput.safeParse({ roomCount: 2, seed: 1 }).success).toBe(false);
    expect(generateInput.safeParse({ roomCount: 31, seed: 1 }).success).toBe(false);
  });
  it("acepta los extremos", () => {
    expect(generateInput.safeParse({ roomCount: 3, seed: 0 }).success).toBe(true);
    expect(generateInput.safeParse({ roomCount: 30, seed: 2147483647 }).success).toBe(true);
  });
  it("withContent es opcional y tiene que ser un booleano", () => {
    expect(generateInput.safeParse({ roomCount: 5, seed: 1 }).success).toBe(true);
    expect(generateInput.safeParse({ roomCount: 5, seed: 1, withContent: false }).success).toBe(
      true,
    );
    expect(generateInput.safeParse({ roomCount: 5, seed: 1, withContent: "si" }).success).toBe(
      false,
    );
  });
});

describe("generateRoomInput", () => {
  it("la semilla es opcional", () => {
    expect(generateRoomInput.safeParse({}).success).toBe(true);
    expect(generateRoomInput.safeParse({ seed: 0 }).success).toBe(true);
    expect(generateRoomInput.safeParse({ seed: 2147483647 }).success).toBe(true);
  });
  it("rechaza una semilla negativa, decimal o de más de 2147483647", () => {
    expect(generateRoomInput.safeParse({ seed: -1 }).success).toBe(false);
    expect(generateRoomInput.safeParse({ seed: 1.5 }).success).toBe(false);
    expect(generateRoomInput.safeParse({ seed: 2147483648 }).success).toBe(false);
  });
});

describe("floorInput", () => {
  it("rechaza cols 61", () => {
    expect(floorInput.safeParse({ name: "PB", cols: 61, rows: 10 }).success).toBe(false);
  });
  it("acepta un piso válido", () => {
    expect(floorInput.safeParse({ name: "PB", cols: 60, rows: 1 }).success).toBe(true);
  });
});

describe("dungeonInput y roomInput", () => {
  it("la mazmorra pide nombre", () => {
    expect(dungeonInput.safeParse({ name: "", description: "" }).success).toBe(false);
    expect(dungeonInput.safeParse({ name: "Cripta", description: "" }).success).toBe(true);
  });
  it("la sala acepta una ficha completa y rechaza un tipo desconocido", () => {
    const ok = {
      name: "Sala",
      room_type: "chamber",
      danger: "safe",
      light: "dim",
      length_text: "10 m",
      width_text: "",
      height_text: "",
      read_aloud: "",
      description: "",
      gm_notes: "",
    };
    expect(roomInput.safeParse(ok).success).toBe(true);
    expect(roomInput.safeParse({ ...ok, room_type: "x" }).success).toBe(false);
    // el nombre puede quedar vacío (la pantalla muestra «Sala») pero no pasar de 80
    expect(roomInput.safeParse({ ...ok, name: "  " })).toMatchObject({
      success: true,
      data: { name: "" },
    });
    expect(roomInput.safeParse({ ...ok, name: "a".repeat(81) }).success).toBe(false);
    expect(roomInput.safeParse({ ...ok, length_text: "a".repeat(21) }).success).toBe(false);
  });
});
