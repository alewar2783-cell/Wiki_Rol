import { describe, expect, it } from "vitest";
import { chooseFogRow, type FogRow } from "./choose";

const a: FogRow = { playthroughId: "pt-a", updatedAt: "2026-11-01T10:00:00.000Z" };
const b: FogRow = { playthroughId: "pt-b", updatedAt: "2026-11-05T10:00:00.000Z" };
const c: FogRow = { playthroughId: "pt-c", updatedAt: "2026-11-03T10:00:00.000Z" };

describe("chooseFogRow", () => {
  it("sin filas devuelve null, haya o no partida activa", () => {
    expect(chooseFogRow([], null)).toBeNull();
    expect(chooseFogRow([], "pt-a")).toBeNull();
  });

  it("devuelve la de la partida activa aunque no sea la más reciente", () => {
    expect(chooseFogRow([a, b, c], "pt-a")).toBe(a);
  });

  it("con partida activa y una sola fila que coincide, esa", () => {
    expect(chooseFogRow([b], "pt-b")).toBe(b);
  });

  it("sin partida activa y una sola fila, esa", () => {
    expect(chooseFogRow([c], null)).toBe(c);
  });

  it("con partida activa sin fila propia y una sola fila ajena, null (el mapa está entero)", () => {
    expect(chooseFogRow([c], "pt-otra")).toBeNull();
  });

  it("sin partida activa y varias filas, la de updatedAt más reciente", () => {
    expect(chooseFogRow([a, b, c], null)).toBe(b);
  });

  it("con varias filas y ninguna coincide con la activa, null: nunca la niebla de otra partida", () => {
    expect(chooseFogRow([a, c, b], "pt-otra")).toBeNull();
  });

  it("en un empate de fecha se queda con la primera de la lista", () => {
    const x: FogRow = { playthroughId: "pt-x", updatedAt: "2026-11-05T10:00:00.000Z" };
    expect(chooseFogRow([x, b], null)).toBe(x);
    expect(chooseFogRow([b, x], null)).toBe(b);
  });

  it("compara las fechas como instantes, no como texto", () => {
    const early: FogRow = { playthroughId: "pt-1", updatedAt: "2026-11-05T12:00:00+02:00" };
    const late: FogRow = { playthroughId: "pt-2", updatedAt: "2026-11-05T11:00:00Z" };
    expect(chooseFogRow([early, late], null)).toBe(late);
  });

  it("no modifica la lista recibida", () => {
    const rows = [a, b, c];
    chooseFogRow(rows, null);
    expect(rows).toEqual([a, b, c]);
  });
});
