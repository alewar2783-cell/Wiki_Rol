import { describe, expect, it } from "vitest";
import { safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it("acepta rutas internas", () => {
    expect(safeNextPath("/unirse/ABC123")).toBe("/unirse/ABC123");
    expect(safeNextPath(" /w/eldoria ")).toBe("/w/eldoria");
  });

  it("sin destino, va al panel", () => {
    expect(safeNextPath(null)).toBe("/panel");
    expect(safeNextPath(undefined)).toBe("/panel");
    expect(safeNextPath("")).toBe("/panel");
  });

  it("nunca manda a otra web", () => {
    expect(safeNextPath("https://sitio-malo.com")).toBe("/panel");
    expect(safeNextPath("//sitio-malo.com")).toBe("/panel");
    expect(safeNextPath("/\\sitio-malo.com")).toBe("/panel");
    expect(safeNextPath("sitio-malo.com")).toBe("/panel");
  });
});
