"use client";

import type { IconComponent } from "@/components/icons/icon";
import { ArrowUUpLeftIcon } from "@/components/icons/arrow-u-up-left";
import { ArrowUUpRightIcon } from "@/components/icons/arrow-u-up-right";
import { ArrowUpRightIcon } from "@/components/icons/arrow-up-right";
import { CircleIcon } from "@/components/icons/circle";
import { EraserIcon } from "@/components/icons/eraser";
import { MinusIcon } from "@/components/icons/minus";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { SquareIcon } from "@/components/icons/square";
import { TextTIcon } from "@/components/icons/text-t";
import { es } from "@/i18n/es";
import { MAX_STROKE } from "@/lib/image-edit/schema";
import type { PaletteColor } from "./palette";
import { TOOLS, type EditorState, type Tool } from "./use-editor-state";
import { useThemePalette } from "./use-theme-palette";

const TOOL_ICONS: Record<Tool, IconComponent> = {
  pencil: PencilSimpleIcon,
  line: MinusIcon,
  arrow: ArrowUpRightIcon,
  rect: SquareIcon,
  ellipse: CircleIcon,
  text: TextTIcon,
  eraser: EraserIcon,
};

export type ToolbarViewProps = {
  tool: Tool;
  color: string;
  strokeWidth: number;
  palette: PaletteColor[];
  canUndo: boolean;
  canRedo: boolean;
  onTool: (tool: Tool) => void;
  onColor: (color: string) => void;
  onWidth: (width: number) => void;
  onUndo: () => void;
  onRedo: () => void;
};

// Las clases de color se arman por estado (no se apilan `text-*`/`bg-*` en conflicto: ganaría la que Tailwind
// declare después, no la que se quiere). La herramienta activa lleva fondo de acento y NO tiene hover de reposo.
const iconBase =
  "rounded-wiki inline-flex size-9 items-center justify-center border transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const iconIdle = `${iconBase} border-wiki-border text-wiki-text hover:bg-wiki-header`;
const iconActive = `${iconBase} border-wiki-accent bg-wiki-accent text-wiki-bg`;

// Barra de herramientas del editor de imágenes. Pura: solo dibuja y avisa; el estado vive en `useEditorState`.
export function ToolbarView({
  tool,
  color,
  strokeWidth,
  palette,
  canUndo,
  canRedo,
  onTool,
  onColor,
  onWidth,
  onUndo,
  onRedo,
}: ToolbarViewProps) {
  return (
    <div className="bg-wiki-panel border-wiki-border rounded-wiki flex flex-wrap items-center gap-3 border p-2">
      <div role="group" aria-label={es.imageEditor.tools.label} className="flex items-center gap-1">
        {TOOLS.map((t) => {
          const Icon = TOOL_ICONS[t];
          const label = es.imageEditor.tools[t];
          const active = t === tool;
          return (
            <button
              key={t}
              type="button"
              aria-label={label}
              aria-pressed={active}
              title={label}
              onClick={() => onTool(t)}
              className={active ? iconActive : iconIdle}
            >
              <Icon size={18} aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <div
        role="group"
        aria-label={es.imageEditor.toolbar.colors}
        className="flex flex-wrap items-center gap-1"
      >
        {palette.map((c) => {
          const active = c.value === color;
          return (
            <button
              key={c.value}
              type="button"
              data-color={c.value}
              aria-label={c.label}
              aria-pressed={active}
              title={c.label}
              onClick={() => onColor(c.value)}
              style={{ backgroundColor: c.value }}
              className={`border-wiki-border size-6 rounded-full border ${active ? "ring-wiki-accent ring-2 ring-offset-1" : ""}`}
            />
          );
        })}
      </div>

      <label className="text-wiki-text flex items-center gap-2 text-sm">
        <span className="text-wiki-muted">{es.imageEditor.toolbar.width}</span>
        <input
          type="range"
          min={1}
          max={MAX_STROKE}
          step={1}
          value={strokeWidth}
          aria-label={es.imageEditor.toolbar.width}
          onChange={(e) => onWidth(Number(e.target.value))}
          className="accent-[var(--wiki-accent)]"
        />
        <output className="w-6 text-right tabular-nums">{strokeWidth}</output>
      </label>

      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          aria-label={es.imageEditor.toolbar.undo}
          title={es.imageEditor.toolbar.undo}
          disabled={!canUndo}
          onClick={onUndo}
          className={iconIdle}
        >
          <ArrowUUpLeftIcon size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={es.imageEditor.toolbar.redo}
          title={es.imageEditor.toolbar.redo}
          disabled={!canRedo}
          onClick={onRedo}
          className={iconIdle}
        >
          <ArrowUUpRightIcon size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** Barra conectada al estado del editor, con los colores del tema leídos del DOM. */
export function Toolbar({ state }: { state: EditorState }) {
  const palette = useThemePalette();
  return (
    <ToolbarView
      tool={state.tool}
      color={state.color}
      strokeWidth={state.strokeWidth}
      palette={palette}
      canUndo={state.canUndo}
      canRedo={state.canRedo}
      onTool={state.setTool}
      onColor={state.setColor}
      onWidth={state.setStrokeWidth}
      onUndo={state.undo}
      onRedo={state.redo}
    />
  );
}
