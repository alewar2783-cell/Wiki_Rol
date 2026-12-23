import { ArrowUUpLeftIcon } from "@/components/icons/arrow-u-up-left";
import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { TrashIcon } from "@/components/icons/trash";
import type { ReactNode } from "react";
import { esDungeons } from "@/i18n/dungeons";
import type { PaintInput } from "@/lib/dungeons/fog";

// La fila del pincel de niebla (herramienta «Pincel» de «Dirigir»), sin estado (se prueba con
// renderToStaticMarkup): Mostrar/Tapar, tamaño 1·2·3, Pincel/Rectángulo, Deshacer y Borrar pincel, y una
// leyenda de una línea de lo que se ve en el plano. Quien la usa decide qué hace cada botón.

const t = esDungeons.play.paint;

export type PaintMode = PaintInput["mode"];
export type PaintShape = PaintInput["shape"];
export type PaintSize = PaintInput["size"];

const SIZES: PaintSize[] = [1, 2, 3];

const base =
  "rounded-wiki inline-flex items-center gap-1 border px-2 py-1 text-sm disabled:opacity-40";
const picked = "border-wiki-accent bg-wiki-canvas font-bold";
const plain = "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas";

type Props = {
  mode: PaintMode;
  size: PaintSize;
  shape: PaintShape;
  canUndo: boolean;
  /** Hay algo pintado que borrar. */
  canClear: boolean;
  onMode: (mode: PaintMode) => void;
  onSize: (size: PaintSize) => void;
  onShape: (shape: PaintShape) => void;
  onUndo: () => void;
  onClear: () => void;
};

export function FogToolbarView({
  mode,
  size,
  shape,
  canUndo,
  canClear,
  onMode,
  onSize,
  onShape,
  onUndo,
  onClear,
}: Props) {
  return (
    <div
      role="toolbar"
      aria-label={t.label}
      data-paint-toolbar=""
      className="flex basis-full flex-wrap items-center gap-x-3 gap-y-2"
    >
      <div role="group" aria-label={t.modeLabel} className="flex gap-1">
        {(
          [
            ["show", EyeIcon, t.show],
            ["hide", EyeSlashIcon, t.hide],
          ] as const
        ).map(([one, Icon, text]) => (
          <button
            key={one}
            type="button"
            data-paint-mode={one}
            aria-pressed={mode === one}
            onClick={() => onMode(one)}
            className={`${base} ${mode === one ? picked : plain}`}
          >
            <Icon size={14} aria-hidden /> {text}
          </button>
        ))}
      </div>
      <div role="group" aria-label={t.sizeLabel} className="flex gap-1">
        {SIZES.map((one) => (
          <button
            key={one}
            type="button"
            data-paint-size={one}
            aria-pressed={size === one}
            aria-label={t.sizeOption(one)}
            disabled={shape === "rect"}
            onClick={() => onSize(one)}
            className={`${base} ${size === one ? picked : plain}`}
          >
            {one}
          </button>
        ))}
      </div>
      <div role="group" aria-label={t.shapeLabel} className="flex gap-1">
        {(
          [
            ["brush", t.brush],
            ["rect", t.rect],
          ] as const
        ).map(([one, text]) => (
          <button
            key={one}
            type="button"
            data-paint-shape={one}
            aria-pressed={shape === one}
            onClick={() => onShape(one)}
            className={`${base} ${shape === one ? picked : plain}`}
          >
            {text}
          </button>
        ))}
      </div>
      <div className="flex gap-1">
        <button
          type="button"
          data-paint-undo=""
          disabled={!canUndo}
          onClick={onUndo}
          className={`${base} ${plain}`}
        >
          <ArrowUUpLeftIcon size={14} aria-hidden /> {t.undo}
        </button>
        <button
          type="button"
          data-paint-clear=""
          disabled={!canClear}
          onClick={onClear}
          className={`${base} ${plain}`}
        >
          <TrashIcon size={14} aria-hidden /> {t.clear}
        </button>
      </div>
      <ul
        aria-label={t.legendLabel}
        data-paint-legend=""
        className="text-wiki-muted flex basis-full flex-wrap gap-x-4 gap-y-1 text-xs"
      >
        <Swatch look="hatch">{t.legendHidden}</Swatch>
        <Swatch look="show">{t.legendShown}</Swatch>
        <Swatch look="hide">{t.legendCovered}</Swatch>
      </ul>
    </div>
  );
}

const SWATCH: Record<"hatch" | "show" | "hide", string> = {
  hatch:
    "repeating-linear-gradient(45deg, color-mix(in srgb, var(--wiki-text-muted) 45%, transparent) 0 2px, transparent 2px 5px)",
  show: "color-mix(in srgb, var(--wiki-accent) 14%, transparent)",
  hide: "color-mix(in srgb, var(--wiki-danger) 14%, transparent)",
};

const SWATCH_BORDER: Record<"hatch" | "show" | "hide", string> = {
  hatch: "1px solid var(--wiki-border)",
  show: "2px solid var(--wiki-accent)",
  hide: "2px dashed var(--wiki-danger)",
};

function Swatch({ look, children }: { look: "hatch" | "show" | "hide"; children: ReactNode }) {
  return (
    <li className="flex items-center gap-1">
      <span
        aria-hidden
        style={{
          display: "inline-block",
          width: 14,
          height: 14,
          background: SWATCH[look],
          border: SWATCH_BORDER[look],
        }}
      />
      {children}
    </li>
  );
}
