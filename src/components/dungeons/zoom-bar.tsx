import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { es } from "@/i18n/es";

export const MIN_CELL = 16;
export const MAX_CELL = 48;
export const DEFAULT_CELL = 28;
export const CELL_STEP = 4;

const button = "border-wiki-border bg-wiki-panel rounded-wiki border p-1 disabled:opacity-40";

/** Los botones de zoom del plano (acercar y alejar) con el nivel actual. */
export function ZoomBar({ cell, onZoom }: { cell: number; onZoom: (delta: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className={button}
        aria-label={es.dungeons.zoomOut}
        disabled={cell <= MIN_CELL}
        onClick={() => onZoom(-CELL_STEP)}
      >
        <MinusIcon size={16} aria-hidden />
      </button>
      <button
        type="button"
        className={button}
        aria-label={es.dungeons.zoomIn}
        disabled={cell >= MAX_CELL}
        onClick={() => onZoom(CELL_STEP)}
      >
        <PlusIcon size={16} aria-hidden />
      </button>
      <span className="text-wiki-muted text-xs">{es.dungeons.zoomLevel(cell)}</span>
    </div>
  );
}
