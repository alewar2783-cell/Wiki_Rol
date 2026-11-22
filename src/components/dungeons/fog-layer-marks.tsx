import { boundarySegments, flagRuns, symbolFlags } from "@/lib/dungeons/fog-view";
import type { Rect } from "@/lib/dungeons/types";
import { HATCH_PATTERN_ID } from "./grid-marks";

// La capa de niebla sobre el plano del GM (modo «Dirigir»), pura y sin estado: un rayado tenue sobre las casillas
// que los jugadores NO ven y, donde hay pincel, un relleno y un borde suaves («mostrado» con borde continuo,
// «tapado» con borde punteado, para distinguirlos también sin color). Todo en tiras y contornos, no una casilla por
// elemento. Los colores salen de los tokens del tema. Necesita el patrón de `HatchPattern` en los `defs` del SVG.

type Props = {
  cols: number;
  rows: number;
  /** Lado de una casilla en píxeles. */
  cell: number;
  /** La niebla pintada del piso tal como se ve ahora; `null` = sin pincel. */
  cells: string | null;
  /** Qué casillas ven los jugadores (`visibleGrid`), en el orden del texto de la niebla. */
  visible: readonly boolean[];
  /** Vista previa del rectángulo que se está arrastrando, en casillas. */
  previewRect?: Rect | null | undefined;
};

const BRUSH_LOOK = {
  show: { color: "var(--wiki-accent)", dash: undefined },
  hide: { color: "var(--wiki-danger)", dash: "5 3" },
} as const;

const SYMBOL = { show: "1", hide: "2" } as const;

export function FogLayerView({ cols, rows, cell, cells, visible, previewRect }: Props) {
  const hidden = flagRuns(
    visible.map((one) => !one),
    cols,
    rows,
  );
  return (
    <g data-fog-layer="" pointerEvents="none">
      {hidden.map((run) => (
        <rect
          key={`${run.col},${run.row}`}
          data-fog-hidden={`${run.col},${run.row},${run.len}`}
          x={run.col * cell}
          y={run.row * cell}
          width={run.len * cell}
          height={cell}
          fill={`url(#${HATCH_PATTERN_ID})`}
        />
      ))}
      {(["show", "hide"] as const).map((mode) => {
        const flags = symbolFlags(cells, SYMBOL[mode], cols * rows);
        const runs = flagRuns(flags, cols, rows);
        if (runs.length === 0) return null;
        const { color, dash } = BRUSH_LOOK[mode];
        const outline = boundarySegments(flags, cols, rows)
          .map(([x1, y1, x2, y2]) => `M ${x1 * cell} ${y1 * cell} L ${x2 * cell} ${y2 * cell}`)
          .join(" ");
        return (
          <g key={mode} data-fog-brush={mode}>
            {runs.map((run) => (
              <rect
                key={`${run.col},${run.row}`}
                x={run.col * cell}
                y={run.row * cell}
                width={run.len * cell}
                height={cell}
                fill={`color-mix(in srgb, ${color} 14%, transparent)`}
              />
            ))}
            <path
              d={outline}
              fill="none"
              stroke={color}
              strokeWidth={2}
              strokeDasharray={dash}
              strokeLinecap="square"
            />
          </g>
        );
      })}
      {previewRect && (
        <rect
          data-fog-preview=""
          x={previewRect.x * cell}
          y={previewRect.y * cell}
          width={previewRect.w * cell}
          height={previewRect.h * cell}
          fill="none"
          stroke="var(--wiki-accent)"
          strokeWidth={2}
          strokeDasharray="6 4"
        />
      )}
    </g>
  );
}
