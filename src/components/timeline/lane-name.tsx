import { es } from "@/i18n/es";
import { laneFills } from "@/lib/timeline/view";
import type { Lane } from "@/lib/timeline/types";

/** El nombre de un carril con su color; sin carril, «General». */
export function LaneName({ lane }: { lane: Lane | undefined }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      {lane && (
        <span
          aria-hidden
          className="border-wiki-border size-2.5 shrink-0 rounded-full border"
          style={{ backgroundColor: laneFills[lane.color] }}
        />
      )}
      <span className="truncate">{lane?.name ?? es.timeline.screen.general}</span>
    </span>
  );
}
