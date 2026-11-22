import { describe, expect, test } from "vitest";
import { parsePlayerDungeon } from "./player-parse";
import type { PlayerDungeon } from "./player-types";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** Un piso de 3 × 2 casillas, con una sala revelada, una puerta, un pin y una ficha. */
const valid = (): PlayerDungeon => ({
  dungeon: { id: ID(1), name: "Cripta" },
  playthroughId: ID(2),
  floors: [{ id: ID(3), name: "Planta baja", cols: 3, rows: 2, position: "a0" }],
  floorId: ID(3),
  cols: 3,
  rows: 2,
  visible: "110100",
  rooms: [
    {
      id: ID(4),
      x: 0,
      y: 0,
      w: 2,
      h: 1,
      name: "Entrada",
      roomType: "entrance",
      light: "dim",
      readAloud: "",
    },
  ],
  doors: [{ id: ID(5), x: 0, y: 1, side: "n", kind: "normal", open: false }],
  pins: [
    { id: ID(6), x: 1, y: 0, pinType: "loot", label: "Cofre", quantity: 2, resolved: false },
    { id: ID(7), x: null, y: null, pinType: "note", label: "Humo", quantity: null, resolved: true },
  ],
  tokens: [{ id: ID(8), label: "Lyra", col: 0, row: 0, colorIndex: 0 }],
  partyRoomId: ID(4),
});

describe("parsePlayerDungeon", () => {
  test("acepta la forma completa y la devuelve igual", () => {
    expect(parsePlayerDungeon(valid())).toEqual(valid());
  });

  test("acepta listas vacías y sin grupo", () => {
    const empty = { ...valid(), rooms: [], doors: [], pins: [], tokens: [], partyRoomId: null };
    expect(parsePlayerDungeon(empty)).toEqual(empty);
  });

  test.each([null, undefined, 42, "texto", [], true])("rechaza %j", (value) => {
    expect(parsePlayerDungeon(value)).toBeNull();
  });

  test("rechaza una `visible` de largo distinto de cols * rows", () => {
    expect(parsePlayerDungeon({ ...valid(), visible: "11010" })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), visible: "1101000" })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), visible: "" })).toBeNull();
  });

  test("rechaza una `visible` con algo que no es 0 o 1 (la «2» de la niebla nunca llega)", () => {
    expect(parsePlayerDungeon({ ...valid(), visible: "110200" })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), visible: "11010x" })).toBeNull();
  });

  test("rechaza medidas que no son enteros positivos", () => {
    expect(parsePlayerDungeon({ ...valid(), cols: 0, visible: "" })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), cols: 1.5 })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), rows: -2 })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), cols: "3" })).toBeNull();
  });

  test.each(["dungeon", "playthroughId", "floors", "floorId", "visible", "rooms", "doors", "pins"])(
    "rechaza si falta %s",
    (key) => {
      const value: Record<string, unknown> = { ...valid() };
      delete value[key];
      expect(parsePlayerDungeon(value)).toBeNull();
    },
  );

  test("rechaza listas que no son listas", () => {
    expect(parsePlayerDungeon({ ...valid(), rooms: null })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), tokens: {} })).toBeNull();
  });

  test("rechaza una sala con tipo o luz desconocidos, o sin tamaño", () => {
    const room = valid().rooms[0]!;
    expect(parsePlayerDungeon({ ...valid(), rooms: [{ ...room, roomType: "dragon" }] })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), rooms: [{ ...room, light: "blinding" }] })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), rooms: [{ ...room, w: 0 }] })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), rooms: [{ ...room, x: -1 }] })).toBeNull();
  });

  test("una puerta secreta no existe para el jugador: solo normal o locked", () => {
    const door = valid().doors[0]!;
    expect(parsePlayerDungeon({ ...valid(), doors: [{ ...door, kind: "secret" }] })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), doors: [{ ...door, kind: "locked" }] })).not.toBeNull();
    expect(parsePlayerDungeon({ ...valid(), doors: [{ ...door, side: "e" }] })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), doors: [{ ...door, open: "si" }] })).toBeNull();
  });

  test("un pin tiene las dos coordenadas o ninguna", () => {
    const pin = valid().pins[0]!;
    expect(parsePlayerDungeon({ ...valid(), pins: [{ ...pin, x: 1, y: null }] })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), pins: [{ ...pin, x: null, y: 1 }] })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), pins: [{ ...pin, x: 1.5 }] })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), pins: [{ ...pin, resolved: "no" }] })).toBeNull();
  });

  test("rechaza una ficha con casilla no entera o color negativo", () => {
    const token = valid().tokens[0]!;
    expect(parsePlayerDungeon({ ...valid(), tokens: [{ ...token, col: 0.5 }] })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), tokens: [{ ...token, colorIndex: -1 }] })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), tokens: [{ ...token, label: 7 }] })).toBeNull();
  });

  test("rechaza un piso mal formado", () => {
    const floor = valid().floors[0]!;
    expect(parsePlayerDungeon({ ...valid(), floors: [{ ...floor, cols: 0 }] })).toBeNull();
    expect(parsePlayerDungeon({ ...valid(), floors: [{ ...floor, name: null }] })).toBeNull();
  });

  test("`partyRoomId` es un id o null; si falta es un error", () => {
    expect(parsePlayerDungeon({ ...valid(), partyRoomId: 5 })).toBeNull();
    const value: Record<string, unknown> = { ...valid() };
    delete value.partyRoomId;
    expect(parsePlayerDungeon(value)).toBeNull();
  });

  test("lo que no está en el contrato se descarta (no llega a la pantalla)", () => {
    const withExtra = {
      ...valid(),
      gmNotes: "CANARIO-mazmorra-nota",
      rooms: [{ ...valid().rooms[0]!, description: "CANARIO-mazmorra-descripcion" }],
    };
    const parsed = parsePlayerDungeon(withExtra);
    expect(parsed).toEqual(valid());
    expect(JSON.stringify(parsed)).not.toContain("CANARIO");
  });

  test("un texto JSON sin parsear no es válido (el rpc ya devuelve el objeto)", () => {
    expect(parsePlayerDungeon(JSON.stringify(valid()))).toBeNull();
  });
});
