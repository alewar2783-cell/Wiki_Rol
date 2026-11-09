import { afterEach, describe, expect, it, vi } from "vitest";
import { compressImage, compressToWebp, ImageDecodeError } from "./compress-to-webp";

describe("compressImage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("si el navegador no puede leer la imagen, lanza ImageDecodeError (con la causa)", async () => {
    const cause = new DOMException("The source image could not be decoded.", "InvalidStateError");
    vi.stubGlobal("createImageBitmap", () => Promise.reject(cause));
    const file = new File(["no soy una imagen"], "x.png", { type: "image/png" });
    const error = await compressImage(file, 100).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ImageDecodeError);
    expect((error as ImageDecodeError).cause).toBe(cause);
    await expect(compressToWebp(file, 100)).rejects.toBeInstanceOf(ImageDecodeError);
  });
});
