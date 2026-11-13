import Konva from "konva";
import { tintPixels, type FilterStep } from "@/lib/image-edit/filters";
import type { Shape } from "@/lib/image-edit/schema";
import { shapeNode } from "@/lib/image-edit/shapes";

// F9a: piezas de Konva compartidas por el escenario en pantalla y el de exportación.
// Las dos escenas aplican el MISMO plan de filtros con la MISMA función y dibujan las formas desde los
// MISMOS descriptores (`shapeNode`), así lo que se ve es lo que se exporta.
// Este módulo importa Konva (toca `window`): solo se carga desde componentes `ssr: false`.

type FilterFunction = (this: Konva.Node, imageData: ImageData) => void;

/**
 * Posterizado de Konva (`levels = round(valor·254) + 1`, escalones de `255/levels`) pero SIN tocar el canal alfa:
 * el `Konva.Filters.Posterize` también cuantiza el alfa y se comería los bordes translúcidos de las capas de mapa.
 */
const posterizeKeepAlpha: FilterFunction = function (imageData) {
  const levels = Math.round(this.getAttr("levels") * 254) + 1;
  const scale = 255 / levels;
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.floor((data[i] ?? 0) / scale) * scale;
    data[i + 1] = Math.floor((data[i + 1] ?? 0) / scale) * scale;
    data[i + 2] = Math.floor((data[i + 2] ?? 0) / scale) * scale;
  }
};

/** Tinte por mezcla lineal (`tintPixels`); color e intensidad viajan como atributos del nodo. */
const tintFilter: FilterFunction = function (imageData) {
  tintPixels(imageData.data, String(this.getAttr("tintColor")), Number(this.getAttr("tintAmount")));
};

/**
 * Aplica el plan de filtros a un nodo de imagen y lo cachea a la resolución de la imagen (`pixelRatio: 1`),
 * para que pixelado y posterizado midan lo mismo en pantalla y al exportar. Sin pasos, quita la caché.
 */
export function applyFilterPlan(node: Konva.Image, plan: FilterStep[]): void {
  const filters: FilterFunction[] = [];
  for (const step of plan) {
    const p = step.params;
    switch (step.name) {
      case "brighten":
        node.brightness(Number(p.brightness));
        filters.push(Konva.Filters.Brighten as FilterFunction);
        break;
      case "contrast":
        node.contrast(Number(p.contrast));
        filters.push(Konva.Filters.Contrast as FilterFunction);
        break;
      case "hsl":
        node.saturation(Number(p.saturation));
        node.hue(Number(p.hue));
        filters.push(Konva.Filters.HSL as FilterFunction);
        break;
      case "sepia":
        filters.push(Konva.Filters.Sepia as FilterFunction);
        break;
      case "grayscale":
        filters.push(Konva.Filters.Grayscale as FilterFunction);
        break;
      case "pixelate":
        node.pixelSize(Number(p.pixelSize));
        filters.push(Konva.Filters.Pixelate as FilterFunction);
        break;
      case "posterize":
        node.levels(Number(p.levels));
        filters.push(posterizeKeepAlpha);
        break;
      case "tint":
        node.setAttr("tintColor", String(p.color));
        node.setAttr("tintAmount", Number(p.amount));
        filters.push(tintFilter);
        break;
    }
  }
  node.filters(filters);
  if (filters.length === 0) {
    node.clearCache();
    return;
  }
  node.cache({ pixelRatio: 1 });
}

/** Nodo de Konva de una anotación (para el escenario de exportación; el de pantalla usa react-konva con el mismo descriptor). */
export function buildShapeNode(shape: Shape): Konva.Shape {
  const { component, props } = shapeNode(shape);
  switch (component) {
    case "Line":
      return new Konva.Line(props as Konva.LineConfig);
    case "Arrow":
      return new Konva.Arrow(props as Konva.ArrowConfig);
    case "Rect":
      return new Konva.Rect(props as Konva.RectConfig);
    case "Ellipse":
      return new Konva.Ellipse(props as Konva.EllipseConfig);
    case "Text":
      return new Konva.Text(props as Konva.TextConfig);
  }
}
