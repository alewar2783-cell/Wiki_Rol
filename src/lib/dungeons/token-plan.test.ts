import { describe, expect, it } from "vitest";
import { moveEffect, planPlace, planPut } from "./token-plan";
import type { Token } from "./tokens";

const roster = [
  { participationId: "p1", name: "Lyra" },
  { participationId: "p2", name: "Brann" },
];
const token = (id: string, participationId: string, extra: Partial<Token> = {}): Token => ({
  id,
  participationId,
  label: id,
  floorId: "f1",
  col: 0,
  row: 0,
  ...extra,
});
const rooms = [
  { id: "r1", x: 1, y: 1, w: 2, h: 2 },
  { id: "r2", x: 5, y: 1, w: 2, h: 2 },
];

describe("planPlace (tocar una casilla con un jugador elegido)", () => {
  it("sin ficha, la pone", () => {
    expect(planPlace("p1", 3, 2, roster, [], true)).toEqual({
      kind: "add",
      entry: roster[0],
      col: 3,
      row: 2,
    });
  });

  it("con ficha, la mueve (con lo que diga «Revelar al entrar»)", () => {
    const tokens = [token("t1", "p1")];
    expect(planPlace("p1", 3, 2, roster, tokens, true)).toEqual({
      kind: "move",
      tokenId: "t1",
      col: 3,
      row: 2,
      reveal: true,
    });
    expect(planPlace("p1", 3, 2, roster, tokens, false)).toMatchObject({ reveal: false });
  });

  it("un jugador que no está en la lista, o con la ficha todavía provisoria, no hace nada", () => {
    expect(planPlace("zz", 1, 1, roster, [], true)).toBeNull();
    expect(planPlace("p1", 1, 1, roster, [token("new:p1", "p1")], true)).toBeNull();
  });
});

describe("planPut (Poner)", () => {
  const put = (tokens: Token[], id = "p1", near: (typeof rooms)[number] | null = null) =>
    planPut(id, roster, tokens, "f1", rooms, 10, 5, near);

  it("sin ficha, la pone en la primera casilla libre de la sala del grupo", () => {
    expect(put([token("t2", "p2", { col: 5, row: 1 })], "p1", rooms[1] ?? null)).toEqual({
      kind: "add",
      entry: roster[0],
      col: 6,
      row: 1,
    });
  });

  it("con ficha en otro piso, la trae sin revelar nada", () => {
    const plan = put([token("t1", "p1", { floorId: "f2", col: 9, row: 4 })]);
    expect(plan).toEqual({ kind: "move", tokenId: "t1", col: 1, row: 1, reveal: false });
  });

  it("no pisa las fichas de este piso", () => {
    const plan = put([token("t2", "p2", { col: 1, row: 1 })]);
    expect(plan).toMatchObject({ kind: "add", col: 2, row: 1 });
  });

  it("si el piso está lleno avisa; sin jugador o con ficha provisoria no hace nada", () => {
    const full = Array.from({ length: 10 * 5 }, (_, i) =>
      token(`x${i}`, `q${i}`, { col: i % 10, row: Math.floor(i / 10) }),
    );
    expect(put(full)).toEqual({ kind: "full" });
    expect(put([], "zz")).toBeNull();
    expect(put([token("new:p1", "p1")])).toBeNull();
  });
});

describe("moveEffect", () => {
  const here = token("t1", "p1", { col: 0, row: 0 });

  it("devuelve la ficha en su casilla nueva y, con revelar, la sala de llegada", () => {
    expect(moveEffect(here, "f1", 5, 2, rooms, true)).toEqual({
      value: { ...here, col: 5, row: 2 },
      revealRoomId: "r2",
    });
  });

  it("sin revelar, o en una casilla sin sala, no revela nada", () => {
    expect(moveEffect(here, "f1", 5, 2, rooms, false)?.revealRoomId).toBeNull();
    expect(moveEffect(here, "f1", 9, 4, rooms, true)?.revealRoomId).toBeNull();
  });

  it("la misma casilla del mismo piso no es un movimiento; la misma casilla de otro piso sí", () => {
    expect(moveEffect(here, "f1", 0, 0, rooms, true)).toBeNull();
    expect(moveEffect(here, "f2", 0, 0, rooms, true)?.value.floorId).toBe("f2");
  });
});
