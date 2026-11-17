import { describe, expect, it } from "vitest";
import { parseGenerateInput } from "./generate-input";

describe("parseGenerateInput", () => {
  it("acepta valores válidos", () => {
    expect(parseGenerateInput("8", "42")).toEqual({ ok: true, roomCount: 8, seed: 42 });
    expect(parseGenerateInput(" 8 ", " 42 ")).toEqual({ ok: true, roomCount: 8, seed: 42 });
  });

  it("acepta los bordes: 3 y 30 salas, semilla 0 y 2147483647", () => {
    expect(parseGenerateInput("3", "0")).toEqual({ ok: true, roomCount: 3, seed: 0 });
    expect(parseGenerateInput("30", "2147483647")).toEqual({
      ok: true,
      roomCount: 30,
      seed: 2147483647,
    });
  });

  it("rechaza fuera de rango", () => {
    expect(parseGenerateInput("2", "1").ok).toBe(false);
    expect(parseGenerateInput("31", "1").ok).toBe(false);
    expect(parseGenerateInput("8", "-1").ok).toBe(false);
    expect(parseGenerateInput("8", "2147483648").ok).toBe(false);
  });

  it("rechaza vacío", () => {
    expect(parseGenerateInput("", "1").ok).toBe(false);
    expect(parseGenerateInput("8", "").ok).toBe(false);
    expect(parseGenerateInput("  ", "  ").ok).toBe(false);
  });

  it("rechaza decimales y exponentes en vez de truncarlos", () => {
    expect(parseGenerateInput("8.5", "1").ok).toBe(false);
    expect(parseGenerateInput("8", "4.2").ok).toBe(false);
    expect(parseGenerateInput("1e1", "1").ok).toBe(false);
    expect(parseGenerateInput("8", "1e3").ok).toBe(false);
  });

  it("rechaza texto", () => {
    expect(parseGenerateInput("ocho", "1").ok).toBe(false);
    expect(parseGenerateInput("8", "12abc").ok).toBe(false);
  });
});
