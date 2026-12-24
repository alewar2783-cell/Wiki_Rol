"use client";

import { PiecePicker } from "@/components/atlas/piece-picker";
import { es } from "@/i18n/es";
import type { EditMode } from "@/lib/atlas/edit-tool";
import { MIX_NAMES } from "@/lib/atlas/pieces";

const text = es.maps.atlas.edit;

export const RADIUS = { min: 12, max: 260 };
export const SIZE = { min: 0.3, max: 3 };

export type ToolMode = Exclude<EditMode, { kind: "select" }>;
export const DEFAULT_MODES: { [K in ToolMode["kind"]]: Extract<ToolMode, { kind: K }> } = {
  piece: { kind: "piece", piece: "aldea", size: 1 },
  brush: { kind: "brush", paint: "forest", radius: 60, density: 0.5, size: 1 },
  eraser: { kind: "eraser", radius: 40 },
  road: { kind: "road", line: "caminos", size: 1 },
  zone: { kind: "zone" },
};

/** Los ajustes de la herramienta elegida: qué pieza, qué mezcla, qué ancho. */
export function ModePanel({
  mode,
  onChange,
}: {
  mode: ToolMode;
  onChange: (mode: ToolMode) => void;
}) {
  if (mode.kind === "road" || mode.kind === "zone") {
    return (
      <>
        <h2 className="font-bold">{text.modes[mode.kind]}</h2>
        {mode.kind === "road" && (
          <div role="group" aria-label={text.lineKind} className="flex flex-wrap gap-1">
            {(["caminos", "calles", "muros"] as const).map((line) => (
              <button
                key={line}
                type="button"
                aria-pressed={mode.line === line}
                onClick={() => onChange({ ...mode, line })}
                className={`btn btn-sm ${mode.line === line ? "btn-primary" : "btn-quiet"}`}
              >
                {text.kinds[line]}
              </button>
            ))}
          </div>
        )}
        <p>{mode.kind === "road" ? text.lineHints[mode.line] : text.zoneHint}</p>
        {mode.kind === "road" && mode.line !== "caminos" && (
          <Slider
            label={text.size}
            range={SIZE}
            step={0.05}
            value={mode.size}
            onChange={(size) => onChange({ ...mode, size })}
          />
        )}
        <p className="text-wiki-muted text-xs">{text.draftKeys}</p>
      </>
    );
  }
  if (mode.kind === "eraser") {
    return (
      <>
        <h2 className="font-bold">{text.modes.eraser}</h2>
        <p>{text.eraserHint}</p>
        <Slider
          label={text.radius}
          range={RADIUS}
          step={1}
          value={mode.radius}
          onChange={(radius) => onChange({ ...mode, radius })}
        />
      </>
    );
  }
  if (mode.kind === "piece") {
    return (
      <>
        <h2 className="font-bold">{text.modes.piece}</h2>
        <p>{text.pieceHint}</p>
        <Slider
          label={text.size}
          range={SIZE}
          step={0.05}
          value={mode.size}
          onChange={(size) => onChange({ ...mode, size })}
        />
        <PiecePicker piece={mode.piece} onPick={(piece) => onChange({ ...mode, piece })} />
      </>
    );
  }
  const { paint } = mode;
  return (
    <>
      <h2 className="font-bold">{text.modes.brush}</h2>
      <p>{text.brushHint}</p>
      <div role="group" aria-label={text.mix} className="flex flex-wrap gap-1">
        {MIX_NAMES.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={paint === name}
            onClick={() => onChange({ ...mode, paint: name })}
            className={`btn btn-sm ${paint === name ? "btn-primary" : "btn-quiet"}`}
          >
            {text.mixes[name]}
          </button>
        ))}
      </div>
      <Slider
        label={text.radius}
        range={RADIUS}
        step={1}
        value={mode.radius}
        onChange={(radius) => onChange({ ...mode, radius })}
      />
      <Slider
        label={text.density}
        range={{ min: 0, max: 1 }}
        step={0.05}
        value={mode.density}
        onChange={(density) => onChange({ ...mode, density })}
      />
      <Slider
        label={text.size}
        range={SIZE}
        step={0.05}
        value={mode.size}
        onChange={(size) => onChange({ ...mode, size })}
      />
      <details open={typeof paint !== "string"}>
        <summary className="cursor-pointer">{text.onePiece}</summary>
        <div className="pt-2">
          <PiecePicker
            loose
            piece={typeof paint === "string" ? null : paint.piece}
            onPick={(piece) => onChange({ ...mode, paint: { piece } })}
          />
        </div>
      </details>
    </>
  );
}

function Slider({
  label,
  range,
  step,
  value,
  onChange,
}: {
  label: string;
  range: { min: number; max: number };
  step: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex items-center gap-2">
      <span className="text-wiki-muted w-24 shrink-0 text-xs">{label}</span>
      <input
        type="range"
        min={range.min}
        max={range.max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="min-w-0 flex-1 accent-[var(--wiki-accent)]"
      />
    </label>
  );
}
