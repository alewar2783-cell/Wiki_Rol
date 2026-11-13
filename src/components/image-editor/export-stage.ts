import Konva from "konva";
import { es } from "@/i18n/es";
import { thumbSize } from "@/lib/image-edit/export";
import { filterPlan } from "@/lib/image-edit/filters";
import type { EditorDoc } from "@/lib/image-edit/schema";
import { applyFilterPlan, buildShapeNode } from "./scene";

// F9a: exportación. Escenario de Konva FUERA DE PANTALLA, a tamaño real (escala 1) y sin fondo (conserva el alfa),
// construido con los mismos descriptores de formas y la misma función de filtros que el escenario visible.
// Se dibuja UNA vez a un canvas del tamaño exacto de la imagen; cada calidad solo lo vuelve a codificar.
// No se prueba en Vitest (no hay canvas): se verifica a mano en el navegador.

const MIME = "image/webp";
const THUMB_QUALITY = 0.8;

export type RenderedBlobs = {
  /** WebP del tamaño exacto de la imagen original, a la calidad dada (0…1). */
  main: (quality: number) => Promise<Blob>;
  /** WebP de miniatura (lado mayor 480 px), calidad 0,8. */
  thumb: () => Promise<Blob>;
  /** Libera el escenario y los canvas. Hay que llamarlo siempre al terminar. */
  dispose: () => void;
};

const encodeError = () => new Error(es.imageEditor.errors.encode);

/** Un navegador que no sabe codificar WebP devuelve PNG (o `null`): se trata como error. */
function assertWebp(blob: Blob | null): Blob {
  if (!blob || blob.type !== MIME) throw encodeError();
  return blob;
}

function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          try {
            resolve(assertWebp(blob));
          } catch (error) {
            reject(error);
          }
        },
        MIME,
        quality,
      );
    } catch {
      reject(encodeError());
    }
  });
}

export async function renderToBlobs(args: {
  bitmap: ImageBitmap;
  doc: EditorDoc;
  width: number;
  height: number;
}): Promise<RenderedBlobs> {
  const { bitmap, doc, width, height } = args;
  let full: HTMLCanvasElement;
  const stage = new Konva.Stage({ container: document.createElement("div"), width, height });
  try {
    const layer = new Konva.Layer({ listening: false });
    // El lienzo propio de la capa nace a `devicePixelRatio`; en pantallas 2x una imagen de 4096² reservaría
    // un búfer de 8192² que nunca se usa (la exportación dibuja en su propio canvas). Aquí, a 1.
    layer.getCanvas().setPixelRatio(1);
    stage.add(layer);
    const image = new Konva.Image({ image: bitmap, x: 0, y: 0, width, height });
    layer.add(image);
    applyFilterPlan(image, filterPlan(doc.filters));
    for (const shape of doc.annotations) layer.add(buildShapeNode(shape));
    // `toCanvas` dibuja la escena por su cuenta: no hace falta `layer.draw()`.
    full = stage.toCanvas({ pixelRatio: 1 });
  } catch (error) {
    stage.destroy();
    throw error;
  }
  // Ya no se necesita el escenario (ni la caché de filtros): solo queda `full`.
  stage.destroy();

  let disposed = false;
  const live = () => {
    if (disposed) throw encodeError();
    return full;
  };

  return {
    main: (quality) => encode(live(), quality),
    thumb: async () => {
      const source = live();
      const size = thumbSize({ width, height });
      const small = document.createElement("canvas");
      small.width = size.width;
      small.height = size.height;
      try {
        const context = small.getContext("2d");
        if (!context) throw encodeError();
        context.imageSmoothingQuality = "high";
        context.drawImage(source, 0, 0, size.width, size.height);
        return await encode(small, THUMB_QUALITY);
      } finally {
        Konva.Util.releaseCanvas(small);
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      Konva.Util.releaseCanvas(full);
    },
  };
}
