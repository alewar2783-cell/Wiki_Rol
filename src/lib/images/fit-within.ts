// Cálculo puro (sin navegador) para reducir una imagen sin deformarla.
// Se usa antes de subir fotos para ahorrar espacio del plan gratuito (STRUCTURE §6.1).

export type Size = { width: number; height: number };

/**
 * Devuelve el tamaño que entra en un cuadrado de `max` píxeles manteniendo la proporción.
 * Nunca agranda: si la imagen ya es más chica, la deja igual.
 */
export function fitWithin(size: Size, max: number): Size {
  if (size.width <= 0 || size.height <= 0 || max <= 0) {
    throw new RangeError("Las medidas deben ser mayores que 0");
  }
  const scale = Math.min(1, max / Math.max(size.width, size.height));
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
}
