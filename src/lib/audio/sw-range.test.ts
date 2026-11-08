import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

// public/audio-sw-range.js lo usa el service worker (importScripts) y lo prueba este archivo (CommonJS).
const { parseByteRange } = createRequire(import.meta.url)("../../../public/audio-sw-range.js") as {
  parseByteRange: (
    header: string | null,
    size: number,
  ) => { start: number; end: number } | "invalid" | null;
};

describe("parseByteRange", () => {
  it("sin cabecera Range no hay rango", () => {
    expect(parseByteRange(null, 1000)).toBeNull();
  });

  it("un rango cerrado", () => {
    expect(parseByteRange("bytes=0-99", 1000)).toEqual({ start: 0, end: 99 });
  });

  it("un rango abierto llega hasta el final", () => {
    expect(parseByteRange("bytes=500-", 1000)).toEqual({ start: 500, end: 999 });
  });

  it("un rango de sufijo son los últimos bytes", () => {
    expect(parseByteRange("bytes=-100", 1000)).toEqual({ start: 900, end: 999 });
  });

  it("un final más allá del archivo se recorta al último byte", () => {
    expect(parseByteRange("bytes=900-5000", 1000)).toEqual({ start: 900, end: 999 });
  });

  it("rangos fuera del archivo o mal escritos son inválidos (416)", () => {
    for (const header of [
      "bytes=1000-",
      "bytes=5-2",
      "items=0-1",
      "bytes=a-b",
      "bytes=-",
      "bytes=0-1,5-6",
    ]) {
      expect(parseByteRange(header, 1000)).toBe("invalid");
    }
  });
});
