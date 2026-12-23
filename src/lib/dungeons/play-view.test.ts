import { describe, expect, it } from "vitest";
import {
  doorKey,
  doorLook,
  floorRevealKeys,
  isNewTokenId,
  newTokenId,
  nextDoorState,
  NO_ROOM_STATE,
  partyKeys,
  partyPlace,
  planPoint,
  playCounts,
  roomDoors,
  roomIdAtPoint,
  roomKey,
  tokenKey,
  tokenMoveKeys,
} from "./play-view";
import type { PlayState } from "./play-types";
import type { Door, FloorContent, Pin, Room } from "./types";

const room = (id: string): Room => ({
  id,
  x: 0,
  y: 0,
  w: 2,
  h: 2,
  name: id,
  roomType: "chamber",
  danger: "safe",
  light: "lit",
  lengthText: "",
  widthText: "",
  heightText: "",
  readAloud: "",
  description: "",
  gmNotes: "",
});
const pin = (id: string, roomId = "r1"): Pin => ({
  id,
  roomId,
  dx: 0,
  dy: 0,
  kind: "enemy",
  label: "",
  quantity: 1,
  notes: "",
  playerVisible: false,
  beast: null,
  trap: { target: null, checkDice: "", damageDice: "" },
  target: { kind: "none" },
});
const empty = (): PlayState => ({
  rooms: {},
  doors: {},
  pins: {},
  party: null,
  fog: {},
  tokens: {},
});

describe("doorLook", () => {
  it("una puerta secreta sin estado está oculta; las demás, cerradas", () => {
    expect(doorLook("secret", undefined)).toBe("hidden");
    expect(doorLook("normal", undefined)).toBe("closed");
    expect(doorLook("locked", undefined)).toBe("closed");
  });

  it("una secreta revelada o abierta se ve así", () => {
    expect(doorLook("secret", "revealed")).toBe("revealed");
    expect(doorLook("secret", "open")).toBe("open");
  });

  it("una puerta que no es secreta nunca se ve «revelada»: está cerrada o abierta", () => {
    expect(doorLook("normal", "revealed")).toBe("closed");
    expect(doorLook("locked", "open")).toBe("open");
  });
});

describe("nextDoorState", () => {
  it("la secreta cicla oculta → revelada → abierta → oculta", () => {
    expect(nextDoorState("secret", undefined)).toBe("revealed");
    expect(nextDoorState("secret", "revealed")).toBe("open");
    expect(nextDoorState("secret", "open")).toBe("hidden");
  });

  it("las demás alternan cerrada ↔ abierta (cerrada = sin fila)", () => {
    expect(nextDoorState("normal", undefined)).toBe("open");
    expect(nextDoorState("normal", "open")).toBe("hidden");
    expect(nextDoorState("locked", undefined)).toBe("open");
    expect(nextDoorState("locked", "open")).toBe("hidden");
  });

  it("una puerta normal que quedó «revelada» (cambió de tipo) pasa a abierta", () => {
    expect(nextDoorState("normal", "revealed")).toBe("open");
  });

  it("dar la vuelta completa vuelve al punto de partida", () => {
    let state: "revealed" | "open" | undefined;
    const step = (kind: "secret" | "normal") => {
      const next = nextDoorState(kind, state);
      state = next === "hidden" ? undefined : next;
    };
    for (let i = 0; i < 3; i++) step("secret");
    expect(state).toBeUndefined();
    for (let i = 0; i < 2; i++) step("normal");
    expect(state).toBeUndefined();
  });
});

describe("playCounts", () => {
  const content: FloorContent = {
    rooms: [room("r1"), room("r2"), room("r3")],
    doors: [],
    pins: [pin("p1"), pin("p2"), pin("p3", "r2")],
  };

  it("sin estado: todo en cero sobre el total del piso", () => {
    expect(playCounts(content, empty())).toEqual({ rooms: 3, revealed: 0, pins: 3, resolved: 0 });
  });

  it("cuenta reveladas y resueltos del piso", () => {
    const state: PlayState = {
      ...empty(),
      rooms: { r1: { revealed: true, visited: false }, r2: { revealed: false, visited: true } },
      pins: { p1: { resolved: true }, p2: { resolved: false } },
    };
    expect(playCounts(content, state)).toEqual({ rooms: 3, revealed: 1, pins: 3, resolved: 1 });
  });

  it("ignora el estado de salas y pines que no son de este piso", () => {
    const state: PlayState = {
      ...empty(),
      rooms: { otra: { revealed: true, visited: true } },
      pins: { otro: { resolved: true } },
    };
    expect(playCounts(content, state)).toEqual({ rooms: 3, revealed: 0, pins: 3, resolved: 0 });
  });
});

describe("partyPlace", () => {
  const rooms = [room("r1"), room("r2")];

  it("sin grupo, o sin sala, no está en el plano", () => {
    expect(partyPlace(rooms, null)).toEqual({ kind: "none" });
    expect(partyPlace(rooms, { roomId: null })).toEqual({ kind: "none" });
  });

  it("en una sala de este piso", () => {
    expect(partyPlace(rooms, { roomId: "r2" })).toEqual({ kind: "here", room: rooms[1] });
  });

  it("en una sala que no es de este piso", () => {
    expect(partyPlace(rooms, { roomId: "otro-piso" })).toEqual({ kind: "elsewhere" });
  });
});

describe("planPoint", () => {
  it("resta la esquina del plano al punto del puntero", () => {
    expect(planPoint({ left: 100, top: 50 }, 130, 90)).toEqual({ x: 30, y: 40 });
  });

  it("si el plano se corrió (scroll), el mismo puntero cae en otro punto del plano", () => {
    // el contenedor hace scroll: la esquina del plano sube 56 px entre dos eventos
    const before = planPoint({ left: 100, top: 50 }, 130, 90);
    const after = planPoint({ left: 100, top: -6 }, 130, 90);
    expect(after.y - before.y).toBe(56);
  });
});

describe("roomIdAtPoint", () => {
  // r1: casillas x 2..5, y 3..5 ; r2: x 10..13, y 3..5 (cell = 28)
  const rooms = [
    { id: "r1", x: 2, y: 3, w: 4, h: 3 },
    { id: "r2", x: 10, y: 3, w: 4, h: 3 },
  ];

  it("devuelve la sala que contiene el punto", () => {
    expect(roomIdAtPoint(rooms, 2 * 28 + 1, 3 * 28 + 1, 28)).toBe("r1");
    expect(roomIdAtPoint(rooms, 13 * 28 + 27, 5 * 28 + 27, 28)).toBe("r2");
  });

  it("fuera de toda sala (o del plano) devuelve null", () => {
    expect(roomIdAtPoint(rooms, 7 * 28, 4 * 28, 28)).toBeNull();
    expect(roomIdAtPoint(rooms, -5, -5, 28)).toBeNull();
  });

  it("depende del zoom", () => {
    expect(roomIdAtPoint(rooms, 2 * 16 + 1, 3 * 16 + 1, 16)).toBe("r1");
  });
});

describe("claves de lo que está en vuelo", () => {
  it("una sala y una puerta tienen su propia clave", () => {
    expect(roomKey("a")).toBe("room:a");
    expect(doorKey("a")).toBe("door:a");
    expect(roomKey("a")).not.toBe(doorKey("a"));
  });

  it("Revelar piso bloquea solo las salas; Ocultar piso, también las puertas", () => {
    expect(floorRevealKeys("all", ["r1", "r2"], ["d1"])).toEqual(["room:r1", "room:r2"]);
    expect(floorRevealKeys("none", ["r1", "r2"], ["d1"])).toEqual([
      "room:r1",
      "room:r2",
      "door:d1",
    ]);
  });

  it("mover al grupo bloquea al grupo y, si revela, la sala de destino", () => {
    expect(partyKeys("r1", false)).toEqual(["party"]);
    expect(partyKeys("r1", true)).toEqual(["party", "room:r1"]);
    expect(partyKeys(null, true)).toEqual(["party"]);
  });

  it("una ficha ocupa su clave; si revela, también la de la sala de destino", () => {
    expect(tokenKey("t1")).toBe("token:t1");
    expect(tokenMoveKeys("t1", null)).toEqual(["token:t1"]);
    expect(tokenMoveKeys("t1", "r1")).toEqual(["token:t1", "room:r1"]);
  });

  it("el id provisorio de una ficha nueva se reconoce y no choca con uno real", () => {
    expect(isNewTokenId(newTokenId("p1"))).toBe(true);
    expect(isNewTokenId("0b5e7a64-0000-4000-8000-000000000001")).toBe(false);
    expect(tokenKey(newTokenId("p1"))).not.toBe(tokenKey("p1"));
  });

  it("una sala sin estado es «ni revelada ni visitada»", () => {
    expect(NO_ROOM_STATE).toEqual({ revealed: false, visited: false });
  });
});

describe("EMPTY_PLAY_STATE (niebla y fichas)", () => {
  it("arranca sin niebla pintada ni fichas", async () => {
    const { EMPTY_PLAY_STATE } = await import("./play-view");
    expect(EMPTY_PLAY_STATE.fog).toEqual({});
    expect(EMPTY_PLAY_STATE.tokens).toEqual({});
  });
});

describe("roomDoors", () => {
  it("da el lado (n/s/e/w) y la sala vecina para puertas side n y w", () => {
    const top = { ...room("arriba"), x: 0, y: 0, w: 2, h: 2 };
    const bottom = { ...room("abajo"), x: 0, y: 2, w: 2, h: 2 };
    const right = { ...room("derecha"), x: 2, y: 0, w: 2, h: 2 };
    const rooms = [top, bottom, right];
    const dn: Door = { id: "dn", x: 0, y: 2, side: "n", kind: "normal" };
    const dw: Door = { id: "dw", x: 2, y: 0, side: "w", kind: "normal" };
    const doors = [dn, dw];

    expect(roomDoors(top, rooms, doors)).toEqual([
      { door: dn, to: "s", room: bottom },
      { door: dw, to: "e", room: right },
    ]);
    expect(roomDoors(bottom, rooms, doors)).toEqual([{ door: dn, to: "n", room: top }]);
    expect(roomDoors(right, rooms, doors)).toEqual([{ door: dw, to: "w", room: top }]);
  });
});
