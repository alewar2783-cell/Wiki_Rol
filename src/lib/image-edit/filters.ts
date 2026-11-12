import type { Filters } from "./schema";

// F9a (editor de imágenes): plan de filtros. Son solo datos y una función sobre un arreglo;
// no se importa Konva aquí (toca `window`). El componente del canvas traduce cada paso a un filtro de Konva.

export type FilterName =
  "brighten" | "contrast" | "hsl" | "sepia" | "grayscale" | "pixelate" | "posterize" | "tint";

export type FilterStep = { name: FilterName; params: Record<string, number | string> };

/**
 * Pasos de filtro activos, en el orden fijo del editor:
 * brillo, contraste, saturación+tono, sepia, blanco y negro, pixelado, posterizado, tinte.
 * Un filtro apagado (valor neutro) no genera paso.
 */
export function filterPlan(filters: Filters): FilterStep[] {
  const plan: FilterStep[] = [];
  if (filters.brightness !== 0)
    plan.push({ name: "brighten", params: { brightness: filters.brightness } });
  if (filters.contrast !== 0)
    plan.push({ name: "contrast", params: { contrast: filters.contrast } });
  // Konva junta saturación y tono en un único filtro HSL.
  if (filters.saturation !== 0 || filters.hue !== 0) {
    plan.push({ name: "hsl", params: { saturation: filters.saturation, hue: filters.hue } });
  }
  if (filters.sepia) plan.push({ name: "sepia", params: {} });
  if (filters.grayscale) plan.push({ name: "grayscale", params: {} });
  if (filters.pixelate !== 0)
    plan.push({ name: "pixelate", params: { pixelSize: filters.pixelate } });
  if (filters.posterize !== 0)
    plan.push({ name: "posterize", params: { levels: posterizeLevels(filters.posterize) } });
  if (filters.tint && filters.tint.amount > 0) {
    plan.push({ name: "tint", params: { color: filters.tint.color, amount: filters.tint.amount } });
  }
  return plan;
}

/** `true` si ningún filtro altera la imagen. */
export function isIdentity(filters: Filters): boolean {
  return filterPlan(filters).length === 0;
}

/**
 * Mezcla en sitio cada píxel RGBA hacia `color` (`#rrggbb`) con `amount` 0…1. El alfa no se toca.
 * (Tinte «puro»: mezcla lineal, no multiplica como el filtro RGB de Konva.)
 */
export function tintPixels(data: Uint8ClampedArray, color: string, amount: number): void {
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  const keep = 1 - amount;
  for (let i = 0; i + 3 < data.length; i += 4) {
    // `?? 0` solo satisface a `noUncheckedIndexedAccess`: el límite del bucle garantiza que existen.
    data[i] = Math.round((data[i] ?? 0) * keep + r * amount);
    data[i + 1] = Math.round((data[i + 1] ?? 0) * keep + g * amount);
    data[i + 2] = Math.round((data[i + 2] ?? 0) * keep + b * amount);
  }
}

/**
 * Convierte «2…32 pasos» en el valor 0…1 de `Konva.Filters.Posterize`.
 * Konva (lib/filters/Posterize.js) hace `levels = Math.round(valor * 254) + 1` y cuantiza cada canal
 * en `levels` escalones, así que `valor = (pasos - 1) / 254` devuelve exactamente `pasos` escalones.
 */
export function posterizeLevels(steps: number): number {
  return (steps - 1) / 254;
}
