import { describe, expect, it } from "vitest";
import { doorLook, nextDoorState, partyPlace, playCounts } from "./play-view";
import type { PlayState } from "./play-types";
import type { FloorContent, Pin, Room } from "./types";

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
  target: { kind: "none" },
});
const empty = (): PlayState => ({ rooms: {}, doors: {}, pins: {}, party: null });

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
