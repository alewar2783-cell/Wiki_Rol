// Comprime una imagen a WebP EN EL NAVEGADOR antes de subirla (STRUCTURE §6.1).
// Una foto de móvil de 4 MB queda en unos pocos KB.
import { fitWithin, type Size } from "./fit-within";

/** El navegador no pudo leer el archivo como imagen (corrupto, formato raro…). */
export class ImageDecodeError extends Error {
  constructor(cause?: unknown) {
    super("No se pudo leer la imagen", { cause });
    this.name = "ImageDecodeError";
  }
}

/** Reduce la imagen para que quepa en `maxSide` px y la convierte a WebP. Devuelve también sus medidas. */
export async function compressImage(
  file: File,
  maxSide: number,
  quality = 0.85,
): Promise<Size & { blob: Blob }> {
  // createImageBitmap lee la imagen (JPG, PNG, WebP…) y respeta la orientación de la foto
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(
    (cause: unknown) => {
      throw new ImageDecodeError(cause);
    },
  );
  try {
    const { width, height } = fitWithin({ width: bitmap.width, height: bitmap.height }, maxSide);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("El navegador no permite dibujar imágenes");
    }
    context.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error("No se pudo convertir a WebP"))),
        "image/webp",
        quality,
      );
    });
    return { blob, width, height };
  } finally {
    bitmap.close();
  }
}

export async function compressToWebp(file: File, maxSide: number, quality = 0.85): Promise<Blob> {
  return (await compressImage(file, maxSide, quality)).blob;
}
