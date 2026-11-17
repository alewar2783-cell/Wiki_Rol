import {
  DoorOpen,
  Eraser,
  MapPin,
  MousePointer2,
  Pencil,
  RectangleHorizontal,
  Square,
  X,
} from "lucide-react";
import type { ComponentType } from "react";
import { es } from "@/i18n/es";
import type { Tool } from "@/lib/dungeons/editor";

// La barra de herramientas del modo edición, sin estado (se prueba con renderToStaticMarkup): el botón
// Editar/Listo, las seis herramientas y el aviso de error de la última acción.

const t = es.dungeons;

const TOOLS: { tool: Tool; Icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }> }[] = [
  { tool: "select", Icon: MousePointer2 },
  { tool: "room", Icon: Square },
  { tool: "corridor", Icon: RectangleHorizontal },
  { tool: "door", Icon: DoorOpen },
  { tool: "pin", Icon: MapPin },
  { tool: "erase", Icon: Eraser },
];

/** Las herramientas que ya funcionan (una que no esté acá se dibuja deshabilitada). */
export const READY_TOOLS: readonly Tool[] = ["select", "room", "corridor", "door", "pin", "erase"];

type Props = {
  editing: boolean;
  tool: Tool;
  error: string | null;
  pending: boolean;
  onToggleEdit: () => void;
  onTool: (tool: Tool) => void;
  onDismissError: () => void;
};

export function ToolBar({
  editing,
  tool,
  error,
  pending,
  onToggleEdit,
  onTool,
  onDismissError,
}: Props) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* Editar con el puntero no es para pantallas táctiles: el botón solo aparece desde `md` */}
        <button
          type="button"
          data-edit-toggle=""
          aria-pressed={editing}
          onClick={onToggleEdit}
          className={`rounded-wiki hidden items-center gap-1 border px-3 py-1 text-sm md:inline-flex ${
            editing
              ? "bg-wiki-accent text-wiki-bg border-wiki-accent font-bold"
              : "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas"
          }`}
        >
          <Pencil size={14} aria-hidden /> {editing ? t.done : t.edit}
        </button>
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
            <X size={14} aria-hidden />
          </button>
        </p>
      )}
    </div>
  );
}
