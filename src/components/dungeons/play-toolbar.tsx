import type { IconComponent } from "@/components/icons/icon";
import { CursorIcon } from "@/components/icons/cursor";
import { DoorOpenIcon } from "@/components/icons/door-open";
import { MapPinIcon } from "@/components/icons/map-pin";
import { PaintBrushBroadIcon } from "@/components/icons/paint-brush-broad";
import { UserIcon } from "@/components/icons/user";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { esDungeons } from "@/i18n/dungeons";

// Las herramientas del modo «Dirigir», sin estado (se prueba con renderToStaticMarkup): seis botones y la
// ayuda de la elegida. La herramienta decide qué hace un toque sobre el plano.

const t = esDungeons.play;

/** «look» solo mira. «reveal» no está en la barra: se activa desde el final del panel (`tap-reveal.tsx`). */
export type PlayTool = "look" | "reveal" | "paint" | "door" | "pin" | "players" | "party";

const TOOLS: { tool: Exclude<PlayTool, "reveal">; Icon: IconComponent }[] = [
  { tool: "look", Icon: CursorIcon },
  { tool: "paint", Icon: PaintBrushBroadIcon },
  { tool: "door", Icon: DoorOpenIcon },
  { tool: "pin", Icon: MapPinIcon },
  { tool: "players", Icon: UserIcon },
  { tool: "party", Icon: UsersThreeIcon },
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
