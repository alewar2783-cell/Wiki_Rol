import { describe, expect, it } from "vitest";
import {
  applyOverrides,
  dropOverrides,
  dropSettled,
  EMPTY_OVERRIDES,
  putOverride,
  settleOverrides,
  type PlayOverrides,
} from "./play-optimistic";
import type { PlayState } from "./play-types";
import type { Token } from "./tokens";

const tk = (id: string): Token => ({
  id,
  participationId: null,
  label: id,
  floorId: "f1",
  col: 0,
  row: 0,
});

const server = (extra: Partial<PlayState> = {}): PlayState => ({
  rooms: {},
  doors: {},
  pins: {},
  party: null,
  fog: {},
  tokens: {},
  ...extra,
});

describe("applyOverrides", () => {
  it("sin cambios pendientes devuelve el estado tal cual", () => {
    const state = server({ rooms: { r1: { revealed: true, visited: false } } });
    expect(applyOverrides(state, EMPTY_OVERRIDES)).toBe(state);
  });

  it("una sala pedida se ve ya con su valor nuevo (y conserva «visitada»)", () => {
    const state = server({ rooms: { r1: { revealed: false, visited: true } } });
    const overrides = putOverride(EMPTY_OVERRIDES, "rooms", "r1", {
      base: { revealed: false, visited: true },
      value: { revealed: true, visited: true },
    });
    expect(applyOverrides(state, overrides).rooms.r1).toEqual({ revealed: true, visited: true });
  });

  it("una sala sin fila se parte de «ni revelada ni visitada»", () => {
    const overrides = putOverride(EMPTY_OVERRIDES, "rooms", "r1", {
      base: { revealed: false, visited: false },
      value: { revealed: true, visited: false },
    });
    expect(applyOverrides(server(), overrides).rooms.r1?.revealed).toBe(true);
  });

  it("cada id va por su cuenta: varios cambios en vuelo a la vez no se pisan", () => {
    let overrides: PlayOverrides = EMPTY_OVERRIDES;
    overrides = putOverride(overrides, "rooms", "r1", {
      base: { revealed: false, visited: false },
      value: { revealed: true, visited: false },
    });
    overrides = putOverride(overrides, "rooms", "r2", {
      base: { revealed: false, visited: false },
      value: { revealed: true, visited: false },
    });
    overrides = putOverride(overrides, "pins", "p1", {
      base: { resolved: false },
      value: { resolved: true },
    });
    const shown = applyOverrides(server(), overrides);
    expect(shown.rooms.r1?.revealed).toBe(true);
    expect(shown.rooms.r2?.revealed).toBe(true);
    expect(shown.pins.p1?.resolved).toBe(true);
  });

  it("una puerta pedida «oculta» se ve sin fila (la secreta vuelve a esconderse)", () => {
    const state = server({ doors: { d1: "open" } });
    const overrides = putOverride(EMPTY_OVERRIDES, "doors", "d1", {
      base: "open",
      value: "hidden",
    });
    expect("d1" in applyOverrides(state, overrides).doors).toBe(false);
  });

  it("una puerta pedida abierta se ve abierta", () => {
    const overrides = putOverride(EMPTY_OVERRIDES, "doors", "d1", {
      base: "hidden",
      value: "open",
    });
    expect(applyOverrides(server(), overrides).doors.d1).toBe("open");
  });

  it("lo optimista solo vale mientras el servidor siga como estaba (si llegan otros datos, deja de aplicarse)", () => {
    const overrides = putOverride(EMPTY_OVERRIDES, "pins", "p1", {
      base: { resolved: false },
      value: { resolved: true },
    });
    // otro cambio dejó el pin como estaba en otra pestaña… y ya no coincide con la base
    const other = server({ pins: { p1: { resolved: true } } });
    expect(applyOverrides(other, overrides)).toBe(other);
  });

  it("el grupo pedido se ve ya en su sala nueva; sacarlo lo deja sin sala", () => {
    const state = server({ party: { roomId: "r1" } });
    const moved = putOverride(EMPTY_OVERRIDES, "party", "party", { base: "r1", value: "r2" });
    expect(applyOverrides(state, moved).party).toEqual({ roomId: "r2" });
    const removed = putOverride(EMPTY_OVERRIDES, "party", "party", { base: "r1", value: null });
    expect(applyOverrides(state, removed).party).toEqual({ roomId: null });
  });

  it("el grupo sin fila parte de «sin sala»", () => {
    const moved = putOverride(EMPTY_OVERRIDES, "party", "party", { base: null, value: "r2" });
    expect(applyOverrides(server(), moved).party).toEqual({ roomId: "r2" });
  });

  it("una ficha movida se ve ya en su casilla nueva; una quitada, sin fila", () => {
    const here = { ...tk("t1"), col: 1, row: 1 };
    const state = server({ tokens: { t1: here, t2: tk("t2") } });
    const moved = putOverride(EMPTY_OVERRIDES, "tokens", "t1", {
      base: here,
      value: { ...here, col: 4, row: 2 },
    });
    expect(applyOverrides(state, moved).tokens.t1).toMatchObject({ col: 4, row: 2 });
    const removed = putOverride(EMPTY_OVERRIDES, "tokens", "t2", { base: tk("t2"), value: null });
    expect("t2" in applyOverrides(state, removed).tokens).toBe(false);
    expect("t1" in applyOverrides(state, removed).tokens).toBe(true);
  });

  it("una ficha puesta se ve ya con su id provisorio; cuando llega la de verdad deja de dibujarse", () => {
    const fresh = { ...tk("new:p1"), participationId: "p1" };
    const put = putOverride(EMPTY_OVERRIDES, "tokens", "new:p1", { base: null, value: fresh });
    expect(applyOverrides(server(), put).tokens["new:p1"]).toEqual(fresh);
    // el servidor ya trae la ficha de ese jugador (con su id real): no se dibujan dos
    const real = { ...tk("t9"), participationId: "p1" };
    const arrived = server({ tokens: { t9: real } });
    expect(applyOverrides(arrived, put)).toBe(arrived);
  });

  it("un cambio de ficha deja de valer si el servidor ya no la tiene como estaba", () => {
    const base = tk("t1");
    const moved = putOverride(EMPTY_OVERRIDES, "tokens", "t1", {
      base,
      value: { ...base, col: 3 },
    });
    const other = server({ tokens: { t1: { ...base, col: 7 } } });
    expect(applyOverrides(other, moved)).toBe(other);
    const gone = server();
    expect(applyOverrides(gone, moved)).toBe(gone);
  });

  it("no modifica el estado que recibe", () => {
    const state = server({ rooms: { r1: { revealed: false, visited: false } } });
    const copy = JSON.stringify(state);
    applyOverrides(
      state,
      putOverride(EMPTY_OVERRIDES, "rooms", "r1", {
        base: { revealed: false, visited: false },
        value: { revealed: true, visited: false },
      }),
    );
    expect(JSON.stringify(state)).toBe(copy);
  });
});

describe("putOverride / dropOverrides / settleOverrides", () => {
  const entry = (revealed: boolean) => ({
    base: { revealed: false, visited: false },
    value: { revealed, visited: false },
  });

  it("agregar un cambio no toca los otros ni el mapa anterior", () => {
    const first = putOverride(EMPTY_OVERRIDES, "rooms", "r1", entry(true));
    const second = putOverride(first, "rooms", "r2", entry(true));
    expect(Object.keys(first.rooms)).toEqual(["r1"]);
    expect(Object.keys(second.rooms).sort()).toEqual(["r1", "r2"]);
  });

  it("al volver atrás se quita solo el id que falló", () => {
    let overrides = putOverride(EMPTY_OVERRIDES, "rooms", "r1", entry(true));
    overrides = putOverride(overrides, "rooms", "r2", entry(true));
    const reverted = dropOverrides(overrides, "rooms", ["r1"]);
    expect(Object.keys(reverted.rooms)).toEqual(["r2"]);
  });

  it("dropOverrides de ids que no están no rompe nada", () => {
    expect(dropOverrides(EMPTY_OVERRIDES, "pins", ["x"])).toEqual(EMPTY_OVERRIDES);
  });

  it("un cambio que salió bien se marca resuelto y se descarta al llegar datos nuevos", () => {
    let overrides = putOverride(EMPTY_OVERRIDES, "rooms", "r1", entry(true));
    overrides = putOverride(overrides, "rooms", "r2", entry(true));
    overrides = settleOverrides(overrides, "rooms", ["r1"]);
    expect(overrides.rooms.r1?.settled).toBe(true);
    expect(overrides.rooms.r2?.settled).toBeFalsy();
    // dejar de aplicar lo resuelto, pero no lo que sigue en vuelo
    const pruned = dropSettled(overrides);
    expect(Object.keys(pruned.rooms)).toEqual(["r2"]);
  });
});
