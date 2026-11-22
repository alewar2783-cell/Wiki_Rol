import { Brush, DoorOpen, Eye, MapPin, UserRound, Users } from "lucide-react";
import type { ComponentType } from "react";
import { es } from "@/i18n/es";

// Las herramientas del modo «Dirigir», sin estado (se prueba con renderToStaticMarkup): seis botones y la
// ayuda de la elegida. La herramienta decide qué hace un toque sobre el plano.

const t = es.dungeons.play;

export type PlayTool = "reveal" | "paint" | "door" | "pin" | "players" | "party";

const TOOLS: { tool: PlayTool; Icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }> }[] =
  [
    { tool: "reveal", Icon: Eye },
    { tool: "paint", Icon: Brush },
    { tool: "door", Icon: DoorOpen },
    { tool: "pin", Icon: MapPin },
    { tool: "players", Icon: UserRound },
    { tool: "party", Icon: Users },
  ];

export function PlayToolsView({
  tool,
  onTool,
}: {
  tool: PlayTool;
  onTool: (tool: PlayTool) => void;
}) {
  return (
    <>
      <div role="toolbar" aria-label={t.toolsLabel} className="flex flex-wrap gap-1">
        {TOOLS.map(({ tool: one, Icon }) => (
          <button
            key={one}
            type="button"
            data-direct-tool={one}
            aria-pressed={tool === one}
            onClick={() => onTool(one)}
            className={`rounded-wiki inline-flex items-center gap-1 border px-2 py-1 text-sm ${
              tool === one
                ? "border-wiki-accent bg-wiki-canvas font-bold"
                : "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas"
            }`}
          >
            <Icon size={14} aria-hidden /> {t.tools[one]}
          </button>
        ))}
      </div>
      <p data-direct-hint="" className="text-wiki-muted basis-full text-xs">
        {t.toolHints[tool]}
      </p>
    </>
  );
}
