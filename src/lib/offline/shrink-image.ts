import { MAX_IMAGE_SIDE } from "./copy-images";

/** Una imagen achicada para guardarla: el lado más largo, de 1 000 píxeles como mucho. Null si no se pudo leer. */
export async function shrinkImage(blob: Blob): Promise<Blob | null> {
  try {
    const image = await createImageBitmap(blob);
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const small = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.8),
    );
    // Una que ya era chica puede pesar más al volver a comprimirla
    return small && (scale < 1 || small.size < blob.size) ? small : blob;
  } catch {
    return null;
  }
}
