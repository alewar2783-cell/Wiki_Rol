import type { Camera } from "../../../scripts/mapas/kit/atlas/motor.js";

/** Cuánto se puede agrandar o achicar el último dibujo antes de que se note que es una foto. */
const MAX_GROW = 1.4;
const MIN_GROW = 0.75;
/** Qué parte de la pantalla puede quedar sin foto (ahí se ve el suelo del mapa de más afuera). */
const MAX_BARE = 0.15;

/**
 * Dónde va el último dibujo completo, hecho con la cámara `from`, para que acompañe a la cámara `to`. Null si ya no
 * alcanza y hay que dibujar todo de nuevo.
 */
export function stretch(from: Camera, to: Camera, width: number, height: number) {
  const grow = to.k / from.k;
  if (grow > MAX_GROW || grow < MIN_GROW) return null;
  const box = {
    x: (from.x - to.x) * to.k + (width / 2) * (1 - grow),
    y: (from.y - to.y) * to.k + (height / 2) * (1 - grow),
    width: width * grow,
    height: height * grow,
  };
  const bare =
    Math.max(box.x, width - box.x - box.width) > width * MAX_BARE ||
    Math.max(box.y, height - box.y - box.height) > height * MAX_BARE;
  return bare ? null : box;
}
