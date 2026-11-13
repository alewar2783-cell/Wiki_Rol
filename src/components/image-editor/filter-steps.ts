// F9a: pixelado y posterizado usan 0 = apagado y, si no, 2…máximo (el esquema no admite 1).
// Un deslizador con paso 1 pasa por 1 al salir de 0 o al volver a 0; este mapa lo salta según la DIRECCIÓN,
// así se puede operar con las flechas del teclado: 0 → 1 sube a 2 y 2 → 1 baja a 0.

/** `previous` = valor actual del filtro; `next` = el que propone el deslizador. Devuelve 0 o un valor ≥ 2. */
export function stepValue(previous: number, next: number): number {
  if (next >= 2) return next;
  if (next < 1) return 0;
  // next === 1: según de dónde venga
  return next > previous ? 2 : 0;
}
