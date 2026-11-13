import { pinsVisible, unpackMask, type FogMask } from "@/lib/fog/mask";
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
