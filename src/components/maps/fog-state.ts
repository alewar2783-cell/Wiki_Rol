import { type FogGrid, type FogMask, pinsVisible, unpackMask } from "@/lib/fog/mask";
import type { FogData, FogViewer } from "@/server/queries/map-fog";

// F9b (niebla de guerra): la lógica pura de la niebla en el visor. Sin React ni Leaflet, para poder
// probarla en Vitest. El hook `useFogLive` y la capa `FogLayer` solo la usan.

/** Opacidad de la niebla para el GM: translúcida, para seguir viendo el mapa que oculta. */
export const GM_FOG_ALPHA = 140;

/** Opacidad de la niebla para un jugador: opaca, no se adivina lo que hay debajo. */
const PLAYER_FOG_ALPHA = 255;

/**
 * La máscara lista para dibujar. Sin niebla, o con una máscara que no se puede leer con su grilla
 * (longitud mala, no es base64), devuelve `null`: la niebla no tapa nada.
 */
export function fogToMask(fog: FogData | null): FogMask | null {
  if (!fog) return null;
  return unpackMask({ cols: fog.cols, rows: fog.rows, cell: fog.cell }, fog.mask);
}

/**
 * Opacidad de las celdas ocultas: 255 para un jugador o para el GM con «Ver como jugador»;
 * `GM_FOG_ALPHA` para el GM.
 */
export function fogHiddenAlpha(mode: FogData["mode"], asPlayer: boolean): number {
  return mode === "player" || asPlayer ? PLAYER_FOG_ALPHA : GM_FOG_ALPHA;
}

/**
 * Qué niebla queda tras una reconsulta. Si falló se conserva la anterior (que un error no deje el
 * mapa entero a la vista); una respuesta `null` explícita sí quita la niebla.
 */
export function shouldKeepPrevious(
  prev: FogData | null,
  next: FogData | null | "error",
): FogData | null {
  return next === "error" ? prev : next;
}

/**
 * La vista tras una reconsulta: si `fetchFog` rechazó o la respuesta trae `failed` (la lectura en el
 * servidor falló) se conserva la anterior entera; si no, la respuesta manda (incluida una sin niebla).
 */
export function nextView(prev: FogViewer, next: FogViewer | "error"): FogViewer {
  if (next === "error" || next.failed === true) return prev;
  return next;
}

/** Con peticiones solapadas solo vale la respuesta de la última que se hizo. */
export function acceptResponse(latestRequest: number, response: number): boolean {
  return response === latestRequest;
}

/** Lo que el visor necesita para dibujar la niebla. */
export type FogRender = { mask: FogMask | null; alpha: number };

/**
 * Los pines que se dibujan. Solo en la vista de jugador (opaca) los que caen bajo una celda oculta se
 * quitan; el GM los ve todos. Sin niebla o sin máscara legible, todos. Los pines que quedan son los
 * mismos objetos: su `key` no cambia.
 */
export function fogPins<T extends { x: number; y: number }>(
  pins: T[],
  fog: FogRender | undefined,
): T[] {
  if (!fog || !fog.mask || fog.alpha !== PLAYER_FOG_ALPHA) return pins;
  return pinsVisible(pins, fog.mask);
}

/**
 * Dónde va la imagen de la niebla en coordenadas de Leaflet (`[[sur, oeste], [norte, este]]`). La grilla
 * se mide en celdas de `cell` píxeles y `cols * cell` puede pasarse del ancho del mapa (igual con las
 * filas y el alto): si la imagen se estirara solo sobre el mapa, el error crecería hacia la derecha y
 * hacia abajo, y la niebla ya no coincidiría con `isRevealedAt` ni con los pinceles. Se ancla en la
 * esquina de arriba a la izquierda de la imagen y la grilla se pasa por la derecha y por abajo.
 * El eje Y va invertido (`lat = alto - y`), por eso el borde de arriba es `height` y el de abajo
 * `height - rows * cell` (puede quedar bajo 0).
 */
export function fogBounds(grid: FogGrid, height: number): [[number, number], [number, number]] {
  return [
    [height - grid.rows * grid.cell, 0],
    [height, grid.cols * grid.cell],
  ];
}

const instant = (iso: string): number => new Date(iso).getTime();

/**
 * La vista tras llegar un `initial` nuevo del servidor (p. ej. tras `router.refresh()`):
 * - con `failed` no se pisa lo que ya se ve (como en `nextView`);
 * - un `initial` con la niebla ESTRICTAMENTE más vieja que la actual (misma partida y mismo modo) es una
 *   carga atrasada: se conserva la niebla actual, que llegó más fresca por tiempo real, y del `initial`
 *   se toma el resto (`editable`, `reason`);
 * - en cualquier otro caso manda el `initial`, incluso uno correcto sin niebla (quita la niebla).
 */
export function mergeInitial(current: FogViewer, initial: FogViewer): FogViewer {
  if (initial.failed === true) return current;
  const have = current.fog;
  const incoming = initial.fog;
  if (
    have &&
    incoming &&
    have.playthroughId === incoming.playthroughId &&
    have.mode === incoming.mode &&
    instant(incoming.updatedAt) < instant(have.updatedAt)
  ) {
    return { ...initial, fog: have };
  }
  return initial;
}
