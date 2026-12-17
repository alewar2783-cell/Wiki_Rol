import { describe, expect, it } from "vitest";
import { chunk, csvFileName } from "./files";

describe("csvFileName", () => {
  const day = new Date("2026-12-16T12:00:00Z");
  it("agrega la fecha", () => expect(csvFileName("Reinos", day)).toBe("Reinos-2026-12-16.csv"));
  it("saca caracteres prohibidos", () =>
    expect(csvFileName('A/B:C*"D"?', day)).toBe("A B C D-2026-12-16.csv"));
  it("cae a un nombre por defecto", () =>
    expect(csvFileName("///", day)).toBe("coleccion-2026-12-16.csv"));
  it("no empieza con punto", () => expect(csvFileName("..x", day)).toBe("x-2026-12-16.csv"));
});

describe("chunk", () => {
  it("parte en tandas", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 2)).toEqual([]);
  });
});
