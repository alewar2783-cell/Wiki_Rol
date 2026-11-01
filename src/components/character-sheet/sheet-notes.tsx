import { BlockEditor } from "@/components/editor/block-editor";
import { BlockView } from "@/components/editor/block-view";
import { es } from "@/i18n/es";
import type { VariableResult } from "@/engines/formula/variables";
import type { ImageInfo } from "@/server/queries/assets";
import type { BlockNode } from "@/server/queries/blocks";
import type { AudienceOptions } from "@/server/queries/pages";

// Las notas son la página de bloques de la ficha. La dueña las escribe como su diario, el GM con el
// editor completo, y en "Ver como…" solo se leen.

const emptyAudiences = { campaigns: [], playthroughs: [], characters: [], participations: [] };

export function SheetNotes({
  worldId,
  worldSlug,
  pageId,
  blocks,
  images,
  variables,
  mode,
  audiences,
  hasUnsaved,
}: {
  worldId: string;
  worldSlug: string;
  pageId: string;
  blocks: BlockNode[];
  images: Record<string, ImageInfo>;
  variables: Record<string, VariableResult>;
  mode: "owner" | "gm" | "read";
  audiences: AudienceOptions | null;
  hasUnsaved: boolean;
}) {
  if (mode === "read") {
    return blocks.length > 0 ? (
      <BlockView blocks={blocks} images={images} worldSlug={worldSlug} variables={variables} />
    ) : (
      <p className="text-wiki-muted text-sm">{es.sheets.tabs.noNotes}</p>
    );
  }
  return (
    <BlockEditor
      worldId={worldId}
      worldSlug={worldSlug}
      pageId={pageId}
      initialBlocks={blocks}
      initialImages={images}
      audiences={audiences ?? emptyAudiences}
      hasUnsaved={hasUnsaved}
      {...(mode === "owner" ? { playerMode: true } : {})}
    />
  );
}
