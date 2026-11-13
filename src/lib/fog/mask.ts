// F9b (niebla de guerra): máscara de bits de baja resolución como funciones puras.
// Sin DOM ni React: sirve en el navegador y en Node (Vitest). Base64 con btoa/atob, que existen en ambos.
//
// Convenciones (definidas aquí una sola vez; el resto del código y la base de datos las asumen):
// - La grilla cubre el mapa con celdas cuadradas de `cell` píxeles; `cols`/`rows` celdas por lado.
// - 1 bit por celda, 1 = revelada, 0 = oculta. Las celdas van fila por fila: la celda (col, fila) es el
//   índice `fila * cols + col`; el índice `i` vive en el byte `i >> 3`, en el bit `i & 7`
//   (el bit 0 es el menos significativo, y es la celda más a la izquierda de cada grupo de 8).
// - Los bits sobrantes del último byte (más allá de `cols * rows`) siempre valen 0, para que dos
//   máscaras iguales tengan exactamente los mismos bytes.
// - Una forma (círculo, rectángulo, elipse) afecta a una celda cuando el CENTRO de la celda cae dentro
//   de la forma (borde incluido). Por eso un pincel más chico que media celda puede no afectar a ninguna.
// - Fuera de la grilla no se toca nada; un punto fuera del mapa cuenta como revelado.

/** Máximo de celdas por lado de la grilla. */
export const MAX_FOG_CELLS = 512;

export type FogGrid = { cols: number; rows: number; cell: number };

export type FogMask = FogGrid & { bits: Uint8Array };

/** Medida válida (finita y positiva); si no, 1, para no devolver una grilla vacía. */
const sane = (n: number): number => (Number.isFinite(n) && n > 0 ? n : 1);

/**
 * Grilla para un mapa de `width` × `height` píxeles: el lado mayor tiene como máximo 512 celdas,
 * `cell = ceil(lado mayor / 512)`, `cols = ceil(ancho / cell)` y `rows = ceil(alto / cell)`.
 */
export function gridFor(width: number, height: number): FogGrid {
  const w = sane(width);
  const h = sane(height);
  const cell = Math.max(1, Math.ceil(Math.max(w, h) / MAX_FOG_CELLS));
  return { cols: Math.max(1, Math.ceil(w / cell)), rows: Math.max(1, Math.ceil(h / cell)), cell };
}

const byteLength = (cols: number, rows: number): number => Math.ceil((cols * rows) / 8);

/** Longitud exacta del texto base64 (con relleno) de una máscara de `cols` × `rows` celdas. */
export function packedLength(cols: number, rows: number): number {
  return 4 * Math.ceil(byteLength(cols, rows) / 3);
}

/** Pone en 0 los bits que sobran en el último byte. */
function clearPadding(mask: FogMask): void {
  const extra = mask.bits.length * 8 - mask.cols * mask.rows;
  if (extra > 0 && mask.bits.length > 0) {
    const last = mask.bits.length - 1;
    mask.bits[last] = (mask.bits[last] ?? 0) & (0xff >> extra);
  }
}

/** Máscara nueva con todas las celdas reveladas o todas ocultas. */
export function createMask(grid: FogGrid, revealed: boolean): FogMask {
  const mask: FogMask = {
    cols: grid.cols,
    rows: grid.rows,
    cell: grid.cell,
    bits: new Uint8Array(byteLength(grid.cols, grid.rows)),
  };
  fillMask(mask, revealed);
  return mask;
}

/** Copia independiente de la máscara. */
export function cloneMask(mask: FogMask): FogMask {
  return { cols: mask.cols, rows: mask.rows, cell: mask.cell, bits: mask.bits.slice() };
}

/** Revela u oculta todas las celdas. */
export function fillMask(mask: FogMask, revealed: boolean): void {
  mask.bits.fill(revealed ? 0xff : 0);
  clearPadding(mask);
}

// ---------------------------------------------------------------------------------------------
// Base64
// ---------------------------------------------------------------------------------------------

const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;

/** Serializa la máscara a base64 estándar con relleno (largo `packedLength`). */
export function packMask(mask: FogMask): string {
  let binary = "";
  // Por tramos, para no pasarle a `String.fromCharCode` decenas de miles de argumentos de golpe.
  const chunk = 0x2000;
  for (let i = 0; i < mask.bits.length; i += chunk) {
    binary += String.fromCharCode(...mask.bits.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Lee una máscara serializada. Devuelve `null` si el texto no tiene la longitud exacta que
 * corresponde a la grilla o tiene caracteres que no son base64.
 */
export function unpackMask(grid: FogGrid, packed: string): FogMask | null {
  if (packed.length !== packedLength(grid.cols, grid.rows)) return null;
  if (!BASE64_RE.test(packed)) return null;
  let binary: string;
  try {
    binary = atob(packed);
  } catch {
    return null;
  }
  const length = byteLength(grid.cols, grid.rows);
  if (binary.length !== length) return null;
  const bits = new Uint8Array(length);
  for (let i = 0; i < length; i++) bits[i] = binary.charCodeAt(i);
  const mask: FogMask = { cols: grid.cols, rows: grid.rows, cell: grid.cell, bits };
  clearPadding(mask);
  return mask;
}

// ---------------------------------------------------------------------------------------------
// Formas
// ---------------------------------------------------------------------------------------------

/** Rango de índices [min, max] de las celdas cuyo centro puede caer entre `lo` y `hi` (con 1 de margen). */
function cellRange(lo: number, hi: number, cell: number, count: number): [number, number] {
  const min = Math.max(0, Math.ceil(lo / cell - 0.5) - 1);
  const max = Math.min(count - 1, Math.floor(hi / cell - 0.5) + 1);
  return [min, max];
}

function setCell(mask: FogMask, col: number, row: number, reveal: boolean): void {
  const i = row * mask.cols + col;
  const byte = i >> 3;
  const bit = 1 << (i & 7);
  const current = mask.bits[byte] ?? 0;
  mask.bits[byte] = reveal ? current | bit : current & ~bit;
}

/**
 * Recorre las celdas del rectángulo [x0,x1] × [y0,y1] (píxeles, ya ordenado) y aplica `reveal` a
 * las que cumplen `inside(cx, cy)` con el centro de la celda.
 */
function paint(
  mask: FogMask,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  reveal: boolean,
  inside: (cx: number, cy: number) => boolean,
): void {
  const [c0, c1] = cellRange(x0, x1, mask.cell, mask.cols);
  const [r0, r1] = cellRange(y0, y1, mask.cell, mask.rows);
  for (let r = r0; r <= r1; r++) {
    const cy = (r + 0.5) * mask.cell;
    for (let c = c0; c <= c1; c++) {
      if (inside((c + 0.5) * mask.cell, cy)) setCell(mask, c, r, reveal);
    }
  }
}

/**
 * Círculo de centro (cx, cy) y radio `radius` (píxeles del mapa). Afecta a las celdas cuyo centro
 * está a distancia ≤ radio. Radio 0: solo una celda cuyo centro coincida exactamente con el punto,
 * en la práctica ninguna. Radio negativo o valores no finitos: no cambia nada.
 */
export function applyCircle(
  mask: FogMask,
  cx: number,
  cy: number,
  radius: number,
  reveal: boolean,
): void {
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(radius) || radius < 0)
    return;
  const r2 = radius * radius;
  paint(mask, cx - radius, cy - radius, cx + radius, cy + radius, reveal, (px, py) => {
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy <= r2;
  });
}

/** Rectángulo entre dos esquinas opuestas (en cualquier orden). Valores no finitos: no cambia nada. */
export function applyRect(
  mask: FogMask,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  reveal: boolean,
): void {
  if (![x0, y0, x1, y1].every(Number.isFinite)) return;
  const left = Math.min(x0, x1);
  const right = Math.max(x0, x1);
  const top = Math.min(y0, y1);
  const bottom = Math.max(y0, y1);
  paint(
    mask,
    left,
    top,
    right,
    bottom,
    reveal,
    (px, py) => px >= left && px <= right && py >= top && py <= bottom,
  );
}

/**
 * Elipse inscrita en la caja de esquinas opuestas (x0,y0)-(x1,y1), en cualquier orden. Una caja sin
 * ancho o sin alto, o con valores no finitos, no cambia nada.
 */
export function applyEllipse(
  mask: FogMask,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  reveal: boolean,
): void {
  if (![x0, y0, x1, y1].every(Number.isFinite)) return;
  const left = Math.min(x0, x1);
  const right = Math.max(x0, x1);
  const top = Math.min(y0, y1);
  const bottom = Math.max(y0, y1);
  const rx = (right - left) / 2;
  const ry = (bottom - top) / 2;
  if (rx <= 0 || ry <= 0) return;
  const mx = left + rx;
  const my = top + ry;
  paint(mask, left, top, right, bottom, reveal, (px, py) => {
    const nx = (px - mx) / rx;
    const ny = (py - my) / ry;
    return nx * nx + ny * ny <= 1;
  });
}

// ---------------------------------------------------------------------------------------------
// Consultas y dibujo
// ---------------------------------------------------------------------------------------------

/**
 * ¿Está revelado el punto (x, y) en píxeles del mapa? Fuera de la grilla (o con valores no finitos)
 * devuelve `true`: la niebla no tapa lo que no existe. El borde derecho/inferior cuenta como dentro
 * (la base admite un pin con x == ancho): cae en la última columna/fila.
 */
export function isRevealedAt(mask: FogMask, x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
  if (x < 0 || y < 0 || x > mask.cols * mask.cell || y > mask.rows * mask.cell) return true;
  const col = Math.min(Math.floor(x / mask.cell), mask.cols - 1);
  const row = Math.min(Math.floor(y / mask.cell), mask.rows - 1);
  const i = row * mask.cols + col;
  return (((mask.bits[i >> 3] ?? 0) >> (i & 7)) & 1) === 1;
}

/** Los pines cuyo centro está en una celda revelada (o fuera del mapa). Sin máscara, todos. */
export function pinsVisible<T extends { x: number; y: number }>(
  pins: T[],
  mask: FogMask | null,
): T[] {
  if (!mask) return pins;
  return pins.filter((pin) => isRevealedAt(mask, pin.x, pin.y));
}

/**
 * Píxeles RGBA de la niebla (`cols * rows * 4`): negro con `hiddenAlpha` en las celdas ocultas y
 * alfa 0 en las reveladas. Para dibujarla con `ImageData` en un canvas.
 */
export function toRgba(mask: FogMask, hiddenAlpha: number): Uint8ClampedArray {
  const total = mask.cols * mask.rows;
  const out = new Uint8ClampedArray(total * 4);
  for (let i = 0; i < total; i++) {
    const revealed = (((mask.bits[i >> 3] ?? 0) >> (i & 7)) & 1) === 1;
    if (!revealed) out[i * 4 + 3] = hiddenAlpha;
  }
  return out;
}
