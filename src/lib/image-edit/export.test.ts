import { describe, expect, it } from "vitest";
import { canEdit, encodeWithinBudget, exportSize, fitScale, thumbSize } from "./export";

const MB = 1024 * 1024;
/** Un Blob falso que solo declara su peso (no reserva memoria). */
const fakeBlob = (bytes: number) => ({ size: bytes }) as unknown as Blob;

describe("canEdit", () => {
  it("acepta enteros positivos hasta 4096", () => {
    expect(canEdit(4096, 4096)).toBe(true);
    expect(canEdit(1, 1)).toBe(true);
  });
  it("rechaza lo que pasa del tope, lo desconocido y lo no válido", () => {
    expect(canEdit(4097, 100)).toBe(false);
    expect(canEdit(100, 4097)).toBe(false);
    expect(canEdit(null, 100)).toBe(false);
    expect(canEdit(100, null)).toBe(false);
    expect(canEdit(0, 5)).toBe(false);
    expect(canEdit(-3, 5)).toBe(false);
    expect(canEdit(10.5, 5)).toBe(false);
  });
});

describe("exportSize / thumbSize", () => {
  it("exportSize es idéntico al origen (y no el mismo objeto)", () => {
    const src = { width: 1234, height: 567 };
    const out = exportSize(src);
    expect(out).toEqual(src);
    expect(out).not.toBe(src);
  });
  it("thumbSize pone el lado mayor en 480", () => {
    expect(thumbSize({ width: 4000, height: 2000 })).toEqual({ width: 480, height: 240 });
    expect(thumbSize({ width: 2000, height: 4000 })).toEqual({ width: 240, height: 480 });
  });
  it("thumbSize no agranda", () => {
    expect(thumbSize({ width: 300, height: 200 })).toEqual({ width: 300, height: 200 });
  });
  it("thumbSize nunca da 0", () => {
    expect(thumbSize({ width: 4096, height: 1 })).toEqual({ width: 480, height: 1 });
  });
});

describe("encodeWithinBudget", () => {
  it("baja la calidad de 0,9 a 0,8 hasta que entra en 10 MB", async () => {
    const asked: number[] = [];
    const encode = async (q: number) => {
      asked.push(q);
      return fakeBlob(q === 0.9 ? 12 * MB : 8 * MB);
    };
    const res = await encodeWithinBudget(encode);
    expect(asked).toEqual([0.9, 0.8]);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.warn).toBe(false);
      expect(res.blob.size).toBe(8 * MB);
    }
  });

  it("a la primera, si ya entra, no pide más", async () => {
    const asked: number[] = [];
    const res = await encodeWithinBudget(async (q) => {
      asked.push(q);
      return fakeBlob(1 * MB);
    });
    expect(asked).toEqual([0.9]);
    expect(res.ok).toBe(true);
  });

  it("si nunca baja de 30 MB, falla", async () => {
    const asked: number[] = [];
    const res = await encodeWithinBudget(async (q) => {
      asked.push(q);
      return fakeBlob(40 * MB);
    });
    expect(res).toEqual({ ok: false });
    expect(asked[0]).toBe(0.9);
    expect(asked[asked.length - 1]).toBe(0.4);
  });

  it("entre 10 y 30 MB en la calidad mínima: ok con aviso", async () => {
    const res = await encodeWithinBudget(async () => fakeBlob(15 * MB));
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.warn).toBe(true);
  });
});

describe("fitScale", () => {
  it("achica para que la imagen entre en el contenedor", () => {
    expect(fitScale({ width: 500, height: 500 }, { width: 1000, height: 500 })).toBe(0.5);
    expect(fitScale({ width: 500, height: 100 }, { width: 400, height: 400 })).toBe(0.25);
  });
  it("nunca pasa de 1", () => {
    expect(fitScale({ width: 2000, height: 2000 }, { width: 100, height: 100 })).toBe(1);
  });
});
