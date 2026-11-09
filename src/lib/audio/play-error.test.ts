import { describe, expect, it } from "vitest";
import { isRealPlayFailure } from "./play-error";

const error = (name: string) => Object.assign(new Error(name), { name });

describe("isRealPlayFailure", () => {
  it("un play() interrumpido por una pausa o por otra pista no es un fallo", () => {
    expect(isRealPlayFailure(error("AbortError"))).toBe(false);
  });

  it("el navegador que no deja sonar o no entiende el archivo sí lo es", () => {
    expect(isRealPlayFailure(error("NotAllowedError"))).toBe(true);
    expect(isRealPlayFailure(error("NotSupportedError"))).toBe(true);
  });

  it("lo que no se reconoce cuenta como fallo", () => {
    expect(isRealPlayFailure("raro")).toBe(true);
    expect(isRealPlayFailure(undefined)).toBe(true);
  });
});
