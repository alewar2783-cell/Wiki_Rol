import { describe, expect, it, vi } from "vitest";
import { MAX_MAP_BYTES, MAX_MAP_SIDE, WARN_MAP_BYTES } from "./limits";
import {
  type Compress,
  compressMapImage,
  isAcceptedMapType,
  nextQuality,
  QUALITY_MIN,
  QUALITY_START,
  sizeVerdict,
} from "./upload";

const MB = 1024 * 1024;
// Un «blob» falso: solo importa su tamaño
const fake = (bytes: number) => ({ blob: { size: bytes } as Blob, width: 800, height: 600 });
const file = new File(["x"], "mapa.png", { type: "image/png" });

describe("isAcceptedMapType", () => {
  it("acepta JPG, PNG y WebP", () => {
    expect(isAcceptedMapType("image/jpeg")).toBe(true);
    expect(isAcceptedMapType("image/png")).toBe(true);
    expect(isAcceptedMapType("image/webp")).toBe(true);
  });

  it("rechaza lo demás", () => {
    expect(isAcceptedMapType("image/gif")).toBe(false);
    expect(isAcceptedMapType("application/pdf")).toBe(false);
    expect(isAcceptedMapType("")).toBe(false);
  });
});

describe("sizeVerdict", () => {
  it("hasta 10 MB está bien", () => {
    expect(sizeVerdict(WARN_MAP_BYTES)).toBe("ok");
  });

  it("entre 10 MB y 30 MB avisa", () => {
    expect(sizeVerdict(WARN_MAP_BYTES + 1)).toBe("warn");
    expect(sizeVerdict(MAX_MAP_BYTES)).toBe("warn");
  });

  it("más de 30 MB se rechaza", () => {
    expect(sizeVerdict(MAX_MAP_BYTES + 1)).toBe("reject");
  });
});

describe("nextQuality", () => {
  it("si ya entra en 10 MB no baja la calidad", () => {
    expect(nextQuality(QUALITY_START, WARN_MAP_BYTES)).toBeNull();
  });

  it("baja de a 0,1 sin errores de coma flotante", () => {
    expect(nextQuality(0.9, 12 * MB)).toBe(0.8);
    expect(nextQuality(0.7, 12 * MB)).toBe(0.6);
  });

  it("se detiene en la calidad mínima", () => {
    expect(nextQuality(QUALITY_MIN, 12 * MB)).toBeNull();
  });
});

describe("compressMapImage", () => {
  it("una imagen chica se comprime una sola vez, a 8000 px y calidad inicial", async () => {
    const compress = vi.fn<Compress>(async () => fake(2 * MB));
    const result = await compressMapImage(file, compress);
    expect(compress).toHaveBeenCalledTimes(1);
    expect(compress).toHaveBeenCalledWith(file, MAX_MAP_SIDE, QUALITY_START);
    expect(result).toEqual({ ok: true, image: fake(2 * MB), warn: false });
  });

  it("baja la calidad en pasos de 0,1 hasta que entra en 10 MB", async () => {
    const sizes = [14 * MB, 12 * MB, 9 * MB];
    const compress = vi.fn<Compress>(async () => fake(sizes.shift() as number));
    const result = await compressMapImage(file, compress);
    expect(compress.mock.calls.map((call) => call[2])).toEqual([0.9, 0.8, 0.7]);
    expect(result).toEqual({ ok: true, image: fake(9 * MB), warn: false });
  });

  it("si ni con la calidad mínima entra en 10 MB, la sube igual pero avisa", async () => {
    const compress = vi.fn<Compress>(async () => fake(20 * MB));
    const result = await compressMapImage(file, compress);
    expect(compress.mock.calls.at(-1)?.[2]).toBe(QUALITY_MIN);
    expect(result).toEqual({ ok: true, image: fake(20 * MB), warn: true });
  });

  it("si con la calidad mínima pasa de 30 MB, la rechaza", async () => {
    const compress = vi.fn(async () => fake(31 * MB));
    const result = await compressMapImage(file, compress);
    expect(result).toEqual({ ok: false });
  });

  it("los errores de la compresión (imagen que no se decodifica) salen tal cual", async () => {
    const compress = vi.fn(async () => {
      throw new Error("decode");
    });
    await expect(compressMapImage(file, compress)).rejects.toThrow("decode");
  });
});
