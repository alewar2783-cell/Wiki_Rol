// Cuentas puras para dibujar la niebla pintada sobre el plano del GM: de una lista de casillas marcadas a pocas
// formas (tiras y bordes), para que un piso grande no termine en miles de elementos SVG. Sin React ni DOM.

/** Una tira de casillas marcadas contiguas dentro de una fila. */
export type FlagRun = { col: number; row: number; len: number };

/** Un segmento del borde de una zona, en casillas: `[x1, y1, x2, y2]`. */
export type Segment = [number, number, number, number];

/** Las tiras horizontales de casillas marcadas (índice `row * cols + col`). Ninguna cruza el fin de una fila. */
export function flagRuns(flags: readonly boolean[], cols: number, rows: number): FlagRun[] {
  const runs: FlagRun[] = [];
  if (cols <= 0 || rows <= 0) return runs;
  for (let row = 0; row < rows; row++) {
    let col = 0;
    while (col < cols) {
      if (!flags[row * cols + col]) {
        col++;
        continue;
      }
      const start = col;
      while (col < cols && flags[row * cols + col]) col++;
      runs.push({ col: start, row, len: col - start });
    }
  }
  return runs;
}

/**
 * Qué casillas llevan este símbolo de niebla. Sin niebla (`null`) no hay ninguna; entonces hace falta el largo
 * de la grilla (`total`) para devolver una lista del tamaño correcto.
 */
export function symbolFlags(cells: string | null, symbol: "1" | "2", total?: number): boolean[] {
  if (cells === null) return new Array<boolean>(total ?? 0).fill(false);
  return Array.from(cells, (one) => one === symbol);
}

/** Los lados de las casillas marcadas que dan a una casilla sin marcar o al borde del piso: el contorno de la zona. */
export function boundarySegments(flags: readonly boolean[], cols: number, rows: number): Segment[] {
  const segments: Segment[] = [];
  const on = (col: number, row: number) =>
    col >= 0 && col < cols && row >= 0 && row < rows && flags[row * cols + col] === true;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (!on(col, row)) continue;
      if (!on(col, row - 1)) segments.push([col, row, col + 1, row]);
      if (!on(col, row + 1)) segments.push([col, row + 1, col + 1, row + 1]);
      if (!on(col - 1, row)) segments.push([col, row, col, row + 1]);
      if (!on(col + 1, row)) segments.push([col + 1, row, col + 1, row + 1]);
    }
  }
  return segments;
}
