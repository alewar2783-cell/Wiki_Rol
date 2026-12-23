import { describe, expect, test } from "vitest";
import {
  applyRead,
  floorToRequest,
  floorToShow,
  liveStart,
  partyFloorOf,
  shouldReload,
} from "./player-live";
import type { PlayerDungeon } from "./player-types";

const dungeon = (floorId: string, visible = "1"): PlayerDungeon => ({
  dungeon: { id: "d1", name: "Cripta" },
  playthroughId: "p1",
  floors: [{ id: floorId, name: "Piso", cols: 1, rows: 1, position: "a0" }],
  floorId,
  cols: 1,
  rows: 1,
  visible,
  rooms: [],
  doors: [],
  pins: [],
  tokens: [],
  partyRoomId: null,
});

describe("applyRead", () => {
  const before = liveStart(dungeon("f1", "1"));

  test("una lectura buena reemplaza lo que se veía y limpia el aviso", () => {
    const next = dungeon("f1", "0");
    expect(applyRead({ ...before, stale: true }, { status: "ok", data: next })).toEqual({
      data: next,
      stale: false,
    });
  });

  test("un fallo CONSERVA lo que se veía y marca el aviso", () => {
    expect(applyRead(before, { status: "failed" })).toEqual({ data: before.data, stale: true });
  });

  test("que la acción rechace o no responda cuenta como fallo", () => {
    expect(applyRead(before, "error")).toEqual({ data: before.data, stale: true });
  });

  test("un fallo sin nada previo sigue sin nada y avisa", () => {
    expect(applyRead(liveStart(null), { status: "failed" })).toEqual({ data: null, stale: true });
  });

  test("«none» (el GM volvió a ocultar todo) quita lo que se veía, sin aviso", () => {
    expect(applyRead({ ...before, stale: true }, { status: "none" })).toEqual({
      data: null,
      stale: false,
    });
  });

  test("tras un fallo, la siguiente lectura buena recupera", () => {
    const failed = applyRead(before, { status: "failed" });
    const next = dungeon("f2");
    expect(applyRead(failed, { status: "ok", data: next })).toEqual({ data: next, stale: false });
  });
});

describe("floorToRequest", () => {
  test("gana el piso elegido", () => {
    expect(floorToRequest("f2", dungeon("f1"))).toBe("f2");
  });
  test("sin elección, el piso que se muestra", () => {
    expect(floorToRequest(null, dungeon("f1"))).toBe("f1");
  });
  test("sin nada, ninguno (el servidor decide)", () => {
    expect(floorToRequest(null, null)).toBeNull();
  });
});

describe("shouldReload", () => {
  test("relee si el aviso es de esta mazmorra", () => {
    expect(shouldReload("d1", "d1")).toBe(true);
  });
  test("no relee el aviso de otra mazmorra", () => {
    expect(shouldReload("d2", "d1")).toBe(false);
  });
  test.each([null, undefined, "", 5])("relee si el aviso no dice la mazmorra (%j)", (value) => {
    expect(shouldReload(value, "d1")).toBe(true);
  });
});

describe("partyFloorOf", () => {
  test("devuelve el piso si el grupo se ve en la vista, y null si no", () => {
    expect(partyFloorOf(dungeon("f1"))).toBeNull();
    expect(partyFloorOf({ ...dungeon("f2"), partyRoomId: "r1" })).toBe("f2");
  });
});

describe("floorToShow", () => {
  test("salta al piso del grupo solo si cambió de piso", () => {
    expect(floorToShow("f1", "f2", "f1")).toBe("f2");
    expect(floorToShow("f1", "f2", null)).toBe("f2");
    expect(floorToShow("f1", "f2", "f2")).toBe("f1");
  });

  test("no salta con lastParty undefined ni si party es null", () => {
    expect(floorToShow("f1", "f2", undefined)).toBe("f1");
    expect(floorToShow("f1", null, "f2")).toBe("f1");
  });
});
