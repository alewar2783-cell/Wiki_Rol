import Konva from "konva";
import { thumbSize } from "@/lib/image-edit/export";
import { filterPlan } from "@/lib/image-edit/filters";
import type { EditorDoc } from "@/lib/image-edit/schema";
import { applyFilterPlan, buildShapeNode } from "./scene";

// F9a: exportación. Escenario de Konva FUERA DE PANTALLA, a tamaño real (escala 1) y sin fondo (conserva el alfa),
// construido con los mismos descriptores de formas y la misma función de filtros que el escenario visible.
// No se prueba en Vitest (no hay canvas): se verifica a mano en el editor (Task 10).

const MIME = "image/webp";
const THUMB_QUALITY = 0.8;

export type RenderedBlobs = {
  /** WebP del tamaño exacto de la imagen original, a la calidad dada (0…1). */
  main: (quality: number) => Promise<Blob>;
  /** WebP de miniatura (lado mayor 480 px), calidad 0,8. */
  thumb: () => Promise<Blob>;
  /** Destruye el escenario. Hay que llamarlo siempre al terminar. */
  dispose: () => void;
};

/** Un navegador que no sabe codificar WebP devuelve PNG sin avisar: se trata como error. */
function assertWebp(blob: Blob | null): Blob {
  if (!blob || blob.type !== MIME) throw new Error("No se pudo codificar la imagen como WebP.");
  return blob;
}

export async function renderToBlobs(args: {
  bitmap: ImageBitmap;
  doc: EditorDoc;
  width: number;
  height: number;
}): Promise<RenderedBlobs> {
  const { bitmap, doc, width, height } = args;
  const stage = new Konva.Stage({ container: document.createElement("div"), width, height });
  try {
    const layer = new Konva.Layer({ listening: false });
    stage.add(layer);
    const image = new Konva.Image({ image: bitmap, x: 0, y: 0, width, height });
    layer.add(image);
    applyFilterPlan(image, filterPlan(doc.filters));
    for (const shape of doc.annotations) layer.add(buildShapeNode(shape));
    layer.draw();
  } catch (error) {
    stage.destroy();
    throw error;
  }

  return {
    main: async (quality) =>
      assertWebp(await stage.toBlob({ mimeType: MIME, quality, pixelRatio: 1 })),
    thumb: async () => {
      const size = thumbSize({ width, height });
      const small = document.createElement("canvas");
      small.width = size.width;
      small.height = size.height;
      const context = small.getContext("2d");
      if (!context) throw new Error("No se pudo crear la miniatura.");
      context.imageSmoothingQuality = "high";
      context.drawImage(stage.toCanvas({ pixelRatio: 1 }), 0, 0, size.width, size.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        small.toBlob(resolve, MIME, THUMB_QUALITY),
      );
      return assertWebp(blob);
    },
    dispose: () => stage.destroy(),
  };
}
