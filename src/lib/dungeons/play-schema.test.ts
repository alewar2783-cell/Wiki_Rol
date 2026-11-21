import { describe, expect, it } from "vitest";
import {
  DOOR_STATE_INPUTS,
  ROOM_STATE,
  addTokenInput,
  clearDungeonFogInput,
  doorStateInput,
  floorRevealInput,
  moveTokenInput,
  partyInput,
  pinResolvedInput,
  removeTokenInput,
  roomStateInput,
  saveDungeonFogInput,
} from "./play-schema";

const uuid = "b2f1b0c4-5c1e-4a43-8a1d-3f2c6a9d1e77";
const uuid2 = "0c9a3e8e-7d52-4d0e-9b53-6a1f6f2f9d10";

describe("ROOM_STATE", () => {
  it("las dos marcas por sala son booleanas", () => {
    expect(ROOM_STATE.revealed.safeParse(true).success).toBe(true);
    expect(ROOM_STATE.visited.safeParse(false).success).toBe(true);
    expect(ROOM_STATE.revealed.safeParse("si").success).toBe(false);
  });
});

describe("roomStateInput", () => {
  it("acepta revealed, visited o los dos", () => {
    expect(roomStateInput.safeParse({ roomId: uuid, revealed: true }).success).toBe(true);
    expect(roomStateInput.safeParse({ roomId: uuid, visited: false }).success).toBe(true);
    expect(roomStateInput.safeParse({ roomId: uuid, revealed: false, visited: true }).success).toBe(
      true,
    );
  });
  it("rechaza que no venga ninguna de las dos", () => {
    expect(roomStateInput.safeParse({ roomId: uuid }).success).toBe(false);
  });
  it("rechaza un id que no es UUID o valores que no son booleanos", () => {
    expect(roomStateInput.safeParse({ roomId: "x", revealed: true }).success).toBe(false);
    expect(roomStateInput.safeParse({ roomId: uuid, revealed: 1 }).success).toBe(false);
  });
});

describe("doorStateInput", () => {
  it("los estados son hidden, revealed y open", () => {
    expect(DOOR_STATE_INPUTS).toEqual(["hidden", "revealed", "open"]);
    for (const state of DOOR_STATE_INPUTS) {
      expect(doorStateInput.safeParse({ doorId: uuid, state }).success).toBe(true);
    }
  });
  it("rechaza otros estados", () => {
    expect(doorStateInput.safeParse({ doorId: uuid, state: "closed" }).success).toBe(false);
    expect(doorStateInput.safeParse({ doorId: "x", state: "open" }).success).toBe(false);
  });
});

describe("pinResolvedInput", () => {
  it("pide un pin y un booleano", () => {
    expect(pinResolvedInput.safeParse({ pinId: uuid, resolved: true }).success).toBe(true);
    expect(pinResolvedInput.safeParse({ pinId: uuid, resolved: "si" }).success).toBe(false);
    expect(pinResolvedInput.safeParse({ pinId: uuid }).success).toBe(false);
  });
});

describe("partyInput", () => {
  it("acepta una sala o null, y revealOnEnter por defecto falso", () => {
    expect(partyInput.parse({ dungeonId: uuid, roomId: uuid2 })).toEqual({
      dungeonId: uuid,
      roomId: uuid2,
      revealOnEnter: false,
    });
    expect(partyInput.parse({ dungeonId: uuid, roomId: null, revealOnEnter: true })).toEqual({
      dungeonId: uuid,
      roomId: null,
      revealOnEnter: true,
    });
  });
  it("roomId es obligatorio (null = sin sala) y tiene que ser UUID", () => {
    expect(partyInput.safeParse({ dungeonId: uuid }).success).toBe(false);
    expect(partyInput.safeParse({ dungeonId: uuid, roomId: "x" }).success).toBe(false);
    expect(partyInput.safeParse({ dungeonId: "x", roomId: null }).success).toBe(false);
  });
});

describe("floorRevealInput", () => {
  it("el modo es all o none", () => {
    expect(floorRevealInput.safeParse({ floorId: uuid, mode: "all" }).success).toBe(true);
    expect(floorRevealInput.safeParse({ floorId: uuid, mode: "none" }).success).toBe(true);
    expect(floorRevealInput.safeParse({ floorId: uuid, mode: "some" }).success).toBe(false);
    expect(floorRevealInput.safeParse({ floorId: "x", mode: "all" }).success).toBe(false);
  });
});

describe("saveDungeonFogInput", () => {
  it("pide un piso y un texto de 0, 1 y 2", () => {
    expect(saveDungeonFogInput.safeParse({ floorId: uuid, cells: "0120" }).success).toBe(true);
    expect(saveDungeonFogInput.safeParse({ floorId: uuid, cells: "0".repeat(3600) }).success).toBe(
      true,
    );
  });
  it("rechaza símbolos raros, vacío, demasiado largo y piso que no es UUID", () => {
    expect(saveDungeonFogInput.safeParse({ floorId: uuid, cells: "01x" }).success).toBe(false);
    expect(saveDungeonFogInput.safeParse({ floorId: uuid, cells: "013" }).success).toBe(false);
    expect(saveDungeonFogInput.safeParse({ floorId: uuid, cells: "" }).success).toBe(false);
    expect(saveDungeonFogInput.safeParse({ floorId: uuid, cells: "0".repeat(3601) }).success).toBe(
      false,
    );
    expect(saveDungeonFogInput.safeParse({ floorId: "x", cells: "01" }).success).toBe(false);
    expect(saveDungeonFogInput.safeParse({ floorId: uuid }).success).toBe(false);
  });
});

describe("clearDungeonFogInput", () => {
  it("pide solo el piso", () => {
    expect(clearDungeonFogInput.safeParse({ floorId: uuid }).success).toBe(true);
    expect(clearDungeonFogInput.safeParse({ floorId: "x" }).success).toBe(false);
  });
});

describe("addTokenInput", () => {
  const ok = { floorId: uuid, participationId: uuid2, label: "Ana", col: 3, row: 0 };
  it("acepta una ficha de jugador o suelta (participationId null)", () => {
    expect(addTokenInput.safeParse(ok).success).toBe(true);
    expect(addTokenInput.safeParse({ ...ok, participationId: null }).success).toBe(true);
  });
  it("recorta el nombre y exige de 1 a 40 caracteres", () => {
    expect(addTokenInput.parse({ ...ok, label: "  Ana  " }).label).toBe("Ana");
    expect(addTokenInput.safeParse({ ...ok, label: "   " }).success).toBe(false);
    expect(addTokenInput.safeParse({ ...ok, label: "x".repeat(41) }).success).toBe(false);
    expect(addTokenInput.safeParse({ ...ok, label: "x".repeat(40) }).success).toBe(true);
  });
  it("la casilla tiene que ser entera y entre 0 y 59", () => {
    expect(addTokenInput.safeParse({ ...ok, col: -1 }).success).toBe(false);
    expect(addTokenInput.safeParse({ ...ok, row: 60 }).success).toBe(false);
    expect(addTokenInput.safeParse({ ...ok, col: 59, row: 59 }).success).toBe(true);
    expect(addTokenInput.safeParse({ ...ok, col: 1.5 }).success).toBe(false);
  });
  it("rechaza ids que no son UUID y que falte participationId", () => {
    expect(addTokenInput.safeParse({ ...ok, floorId: "x" }).success).toBe(false);
    expect(addTokenInput.safeParse({ ...ok, participationId: "x" }).success).toBe(false);
    expect(addTokenInput.safeParse({ floorId: uuid, label: "A", col: 0, row: 0 }).success).toBe(
      false,
    );
  });
});

describe("moveTokenInput", () => {
  const ok = { tokenId: uuid, floorId: uuid2, col: 2, row: 5 };
  it("revealOnEnter es falso por defecto", () => {
    expect(moveTokenInput.parse(ok)).toEqual({ ...ok, revealOnEnter: false });
    expect(moveTokenInput.parse({ ...ok, revealOnEnter: true }).revealOnEnter).toBe(true);
  });
  it("valida ids y casilla", () => {
    expect(moveTokenInput.safeParse({ ...ok, tokenId: "x" }).success).toBe(false);
    expect(moveTokenInput.safeParse({ ...ok, floorId: "x" }).success).toBe(false);
    expect(moveTokenInput.safeParse({ ...ok, col: -1 }).success).toBe(false);
    expect(moveTokenInput.safeParse({ ...ok, row: 60 }).success).toBe(false);
    expect(moveTokenInput.safeParse({ ...ok, revealOnEnter: "si" }).success).toBe(false);
  });
});

describe("removeTokenInput", () => {
  it("pide solo la ficha", () => {
    expect(removeTokenInput.safeParse({ tokenId: uuid }).success).toBe(true);
    expect(removeTokenInput.safeParse({ tokenId: "x" }).success).toBe(false);
  });
});
