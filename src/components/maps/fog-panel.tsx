"use client";

import type { IconComponent } from "@/components/icons/icon";
import { ArrowUUpLeftIcon } from "@/components/icons/arrow-u-up-left";
import { CircleIcon } from "@/components/icons/circle";
import { CloudFogIcon } from "@/components/icons/cloud-fog";
import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { PaintBrushIcon } from "@/components/icons/paint-brush";
import { SquareIcon } from "@/components/icons/square";
import { es } from "@/i18n/es";
import { type BrushBounds, FOG_TOOLS, type FogTool, toolReveals, toolShape } from "./fog-tools";

// F9b (niebla de guerra): el panel del modo «Niebla» del GM. `FogPanelView` es pura (solo props, se
// prueba con `renderToStaticMarkup`); `FogPanel` la conecta con el editor de la niebla.

export type FogPanelState = "no-playthrough" | "view-as" | "off" | "on";

type ViewProps = {
  state: FogPanelState;
  playthroughName: string | null;
  tool: FogTool;
  brushSize: number;
  bounds: BrushBounds;
  canUndo: boolean;
  asPlayer: boolean;
  busy: boolean;
  error: string | null;
  onTool: (tool: FogTool) => void;
  onBrushSize: (size: number) => void;
  onEnable: () => void;
  onDisable: () => void;
  onRevealAll: () => void;
  onHideAll: () => void;
  onUndo: () => void;
  onAsPlayer: () => void;
};

const t = es.maps.fog;

const SHAPE_ICONS: Record<ReturnType<typeof toolShape>, IconComponent> = {
  brush: PaintBrushIcon,
  rect: SquareIcon,
  ellipse: CircleIcon,
};

const ACTION =
  "rounded-wiki border-wiki-border bg-wiki-panel hover:bg-wiki-canvas inline-flex items-center justify-center gap-1 border px-2 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50";

function ToolButton({
  tool,
  active,
  onTool,
}: {
  tool: FogTool;
  active: boolean;
  onTool: (tool: FogTool) => void;
}) {
  const Icon = SHAPE_ICONS[toolShape(tool)];
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={t.tools[tool]}
      title={t.tools[tool]}
      onClick={() => onTool(tool)}
      className={`rounded-wiki inline-flex items-center gap-1 border px-2 py-1 text-left text-xs ${
        active
          ? "bg-wiki-accent text-wiki-bg border-wiki-accent font-bold"
          : "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas"
      }`}
    >
      <Icon size={14} aria-hidden className="shrink-0" />
      <span className="truncate">{t.tools[tool]}</span>
    </button>
  );
}

export function FogPanelView(props: ViewProps) {
  const { state, error } = props;
  return (
    <section
      aria-label={t.panelLabel}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex h-full flex-col gap-3 overflow-y-auto border p-3 text-sm"
    >
      {state === "no-playthrough" && <p className="text-wiki-muted">{t.noPlaythrough}</p>}
      {state === "view-as" && <p className="text-wiki-muted">{t.viewAs}</p>}
      {state === "off" && (
        <>
          <p className="text-wiki-muted">{t.enableHint}</p>
          <button type="button" disabled={props.busy} onClick={props.onEnable} className={ACTION}>
            <CloudFogIcon size={14} aria-hidden /> {t.enable}
          </button>
        </>
      )}
      {state === "on" && <FogTools {...props} />}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </section>
  );
}

function FogTools({
  playthroughName,
  tool,
  brushSize,
  bounds,
  canUndo,
  asPlayer,
  busy,
  onTool,
  onBrushSize,
  onDisable,
  onRevealAll,
  onHideAll,
  onUndo,
  onAsPlayer,
}: ViewProps) {
  const reveals = FOG_TOOLS.filter((candidate) => toolReveals(candidate));
  const hides = FOG_TOOLS.filter((candidate) => !toolReveals(candidate));
  return (
    <>
      <p className="font-bold">{t.enabledFor(playthroughName ?? "")}</p>

      <div role="group" aria-label={t.toolsLabel} className="grid grid-cols-2 gap-x-2 gap-y-1">
        <p className="text-wiki-muted inline-flex items-center gap-1 text-xs">
          <EyeIcon size={12} aria-hidden /> {t.reveal}
        </p>
        <p className="text-wiki-muted inline-flex items-center gap-1 text-xs">
          <EyeSlashIcon size={12} aria-hidden /> {t.hide}
        </p>
        {reveals.map((revealTool, index) => {
          const hideTool = hides[index];
          return (
            <FogToolRow
              key={revealTool}
              reveal={revealTool}
              hide={hideTool}
              active={tool}
              onTool={onTool}
            />
          );
        })}
      </div>

      <label className="flex flex-col gap-1 text-xs">
        <span className="text-wiki-muted">{t.brushSize}</span>
        <input
          type="range"
          aria-label={t.brushSize}
          min={bounds.min}
          max={bounds.max}
          step={1}
          value={brushSize}
          onChange={(event) => onBrushSize(Number(event.target.value))}
          className="accent-[var(--wiki-accent)]"
        />
      </label>

      <div className="grid grid-cols-2 gap-1">
        <button type="button" disabled={busy} onClick={onRevealAll} className={ACTION}>
          <EyeIcon size={14} aria-hidden /> {t.revealAll}
        </button>
        <button type="button" disabled={busy} onClick={onHideAll} className={ACTION}>
          <EyeSlashIcon size={14} aria-hidden /> {t.hideAll}
        </button>
        <button
          type="button"
          disabled={busy || !canUndo}
          onClick={onUndo}
          className={`${ACTION} col-span-2`}
        >
          <ArrowUUpLeftIcon size={14} aria-hidden /> {t.undo}
        </button>
      </div>

      <button
        type="button"
        aria-pressed={asPlayer}
        title={t.asPlayerHint}
        onClick={onAsPlayer}
        className={`rounded-wiki border px-2 py-1 text-sm ${
          asPlayer
            ? "bg-wiki-accent text-wiki-bg border-wiki-accent font-bold"
            : "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas"
        }`}
      >
        {t.asPlayer}
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={onDisable}
        className={`${ACTION} text-wiki-danger mt-auto`}
      >
        {t.disable}
      </button>
    </>
  );
}

function FogToolRow({
  reveal,
  hide,
  active,
  onTool,
}: {
  reveal: FogTool;
  hide: FogTool | undefined;
  active: FogTool;
  onTool: (tool: FogTool) => void;
}) {
  return (
    <>
      <ToolButton tool={reveal} active={active === reveal} onTool={onTool} />
      {hide ? <ToolButton tool={hide} active={active === hide} onTool={onTool} /> : <span />}
    </>
  );
}

/** Lo que el panel necesita del editor de la niebla (ver `useFogEditor`). */
type PanelProps = Pick<
  ViewProps,
  | "state"
  | "playthroughName"
  | "tool"
  | "brushSize"
  | "bounds"
  | "canUndo"
  | "busy"
  | "error"
  | "onTool"
  | "onBrushSize"
  | "onEnable"
  | "onDisable"
  | "onRevealAll"
  | "onHideAll"
  | "onUndo"
> & { asPlayer: boolean; onAsPlayer: (value: boolean) => void };

/** El panel conectado: pide confirmación antes de desactivar la niebla. */
export function FogPanel({ onAsPlayer, onDisable, ...props }: PanelProps) {
  return (
    <FogPanelView
      {...props}
      onAsPlayer={() => onAsPlayer(!props.asPlayer)}
      onDisable={() => {
        if (!window.confirm(t.disableConfirm(props.playthroughName ?? ""))) return;
        onDisable();
      }}
    />
  );
}
