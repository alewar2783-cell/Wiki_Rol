import type { IconComponent } from "@/components/icons/icon";
import { CursorIcon } from "@/components/icons/cursor";
import { DoorOpenIcon } from "@/components/icons/door-open";
import { EraserIcon } from "@/components/icons/eraser";
import { MapPinIcon } from "@/components/icons/map-pin";
import { RectangleIcon } from "@/components/icons/rectangle";
import { SquareIcon } from "@/components/icons/square";
import { XIcon } from "@/components/icons/x";
import type { ReactNode } from "react";
import { esDungeons } from "@/i18n/dungeons";
import type { Tool } from "@/lib/dungeons/editor";

// La barra de arriba del plano, sin estado (se prueba con renderToStaticMarkup): lo que va siempre (`lead`, el zoom), las
// seis herramientas de Editar, las de Dirigir (llegan como `directTools`) y el aviso de error de la última acción. Los
// botones para cambiar de modo están en la cápsula (`ModeCapsule`).

const t = esDungeons;

const TOOLS: { tool: Tool; Icon: IconComponent }[] = [
  { tool: "select", Icon: CursorIcon },
  { tool: "room", Icon: SquareIcon },
  { tool: "corridor", Icon: RectangleIcon },
  { tool: "door", Icon: DoorOpenIcon },
  { tool: "pin", Icon: MapPinIcon },
  { tool: "erase", Icon: EraserIcon },
];

/** Las herramientas que ya funcionan (una que no esté acá se dibuja deshabilitada). */
export const READY_TOOLS: readonly Tool[] = ["select", "room", "corridor", "door", "pin", "erase"];

type Props = {
  editing: boolean;
  tool: Tool;
  error: string | null;
  pending: boolean;
  onTool: (tool: Tool) => void;
  onDismissError: () => void;
  /** Las herramientas de Dirigir, que se muestran solo mientras se dirige. */
  directTools?: ReactNode;
  lead?: ReactNode;
};

export function ToolBar({
  editing,
  tool,
  error,
  pending,
  onTool,
  onDismissError,
  directTools,
  lead,
}: Props) {
  return (
    <div className="flex shrink-0 flex-col gap-2 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        {lead}
        {directTools}
        {editing && (
          <div role="toolbar" aria-label={t.toolsLabel} className="flex flex-wrap gap-1">
            {TOOLS.map(({ tool: one, Icon }) => {
              const ready = READY_TOOLS.includes(one);
              return (
                <button
                  key={one}
                  type="button"
                  data-tool={one}
                  aria-pressed={tool === one}
                  disabled={!ready}
                  title={ready ? undefined : t.tools.soon}
                  onClick={() => onTool(one)}
                  className={`rounded-wiki inline-flex items-center gap-1 border px-2 py-1 text-sm disabled:opacity-40 ${
                    tool === one
                      ? "border-wiki-accent bg-wiki-canvas font-bold"
                      : "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas"
                  }`}
                >
                  <Icon size={14} aria-hidden /> {t.tools[one]}
                </button>
              );
            })}
          </div>
        )}
        {pending && (
          <span role="status" className="text-wiki-muted text-xs">
            {t.saving}
          </span>
        )}
      </div>
      {editing && <p className="text-wiki-muted text-xs">{t.editHint}</p>}
      {error && (
        <p
          role="alert"
          data-dungeon-error=""
          className="border-wiki-danger text-wiki-danger rounded-wiki flex items-center justify-between gap-2 border px-3 py-1 text-sm"
        >
          <span>{error}</span>
          <button type="button" aria-label={t.dismissError} onClick={onDismissError}>
            <XIcon size={14} aria-hidden />
          </button>
        </p>
      )}
    </div>
  );
}
