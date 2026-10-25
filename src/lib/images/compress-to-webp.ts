// Comprime una imagen a WebP EN EL NAVEGADOR antes de subirla (STRUCTURE §6.1).
// Una foto de móvil de 4 MB queda en unos pocos KB.
import { fitWithin } from "./fit-within";

export async function compressToWebp(file: File, maxSide: number, quality = 0.85): Promise<Blob> {
  // createImageBitmap lee la imagen (JPG, PNG, WebP…) y respeta la orientación de la foto
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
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

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo convertir a WebP"))),
        "image/webp",
        quality,
      );
    });
  } finally {
    bitmap.close();
  }
}
