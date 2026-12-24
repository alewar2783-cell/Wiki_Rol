"use client";

import { AudienceField, ErrorLine, useEditorRun } from "@/components/maps/editor-parts";
import { PageSearch } from "@/components/maps/page-search";
import { es } from "@/i18n/es";
import { type AtlasGmInfo, hiddenMapOf } from "@/lib/atlas/gm";
import type { Atlas, AtlasMark } from "@/lib/atlas/types";
import type { AudienceGroups, VisibilityValue } from "@/lib/visibility";
import {
  createAtlasPage,
  discoverAtlasMark,
  linkAtlasMark,
  setAtlasMapAudience,
  setAtlasMarkAudience,
  showAtlasMap,
} from "@/server/actions/atlas";

// Descubrir y enlazar desde el mapa (solo el GM). Cada cambio se guarda al momento.

export type AtlasGm = {
  info: AtlasGmInfo;
  groups: AudienceGroups;
  /** La partida en curso: para ella son los botones de un toque. */
  playthrough: { id: string; name: string } | null;
};

const text = es.maps.atlas.gm;
const keyOf = (value: VisibilityValue) => `${value.visibility}:${value.visibleTo.join()}`;

/** Aviso de que la partida todavía no ve el mapa entero: sin eso, descubrir un lugar no se nota. */
export function RootNotice({ atlas, worldId, gm }: { atlas: Atlas; worldId: string; gm: AtlasGm }) {
  const { run, error, pending } = useEditorRun();
  const { playthrough } = gm;
  const root = gm.info.maps[atlas.root];
  if (!playthrough || !root || root.seen) return null;
  return (
    <div className="wiki-float bg-wiki-bg! rounded-wiki pointer-events-auto flex max-w-full flex-wrap items-center gap-2 p-2 text-sm">
      <span>{text.rootHidden(playthrough.name)}</span>
      {!root.visibleTo.includes(playthrough.id) && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            void run(() =>
              showAtlasMap({ worldId, mapId: atlas.root, playthroughId: playthrough.id }),
            )
          }
          className="btn btn-sm btn-primary"
        >
          {text.rootShow}
        </button>
      )}
      <ErrorLine message={error} />
    </div>
  );
}

type Props = {
  atlas: Atlas;
  mark: AtlasMark;
  worldId: string;
  worldSlug: string;
  gm: AtlasGm;
};

export function MarkTools({ atlas, mark, worldId, worldSlug, gm }: Props) {
  const { run, error, pending } = useEditorRun();
  const info = gm.info.marks[mark.id];
  if (!info) return null;
  const inner = Object.entries(gm.info.maps).find(([, map]) => map.mark === mark.id);

  return (
    <div className="border-wiki-border flex flex-col gap-3 border-t pt-2 text-sm">
      {mark.kind === "island" ? (
        <p className="text-wiki-muted text-xs">{text.island}</p>
      ) : (
        <Discover atlas={atlas} mark={mark} worldId={worldId} gm={gm} />
      )}

      <section aria-label={text.page} className="flex flex-col gap-2">
        <h3 className="text-wiki-muted text-xs tracking-wide uppercase">{text.page}</h3>
        {mark.page ? (
          <>
            {info.seen && info.pageSeen === false && (
              <p className="text-wiki-muted text-xs">{text.pageHidden}</p>
            )}
            <button
              type="button"
              disabled={pending}
              onClick={() => void run(() => linkAtlasMark(mark.id, null))}
              className="btn btn-sm self-start"
            >
              {text.unlink}
            </button>
          </>
        ) : (
          <>
            <PageSearch
              worldSlug={worldSlug}
              disabled={pending}
              onPick={(page) => void run(() => linkAtlasMark(mark.id, page.id))}
            />
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                void run(() =>
                  createAtlasPage({ worldId, worldSlug, markId: mark.id, title: mark.name }),
                )
              }
              className="btn btn-sm self-start text-left"
            >
              {text.createPage(mark.name)}
            </button>
          </>
        )}
        <ErrorLine message={error} />
      </section>

      {mark.kind !== "island" && (
        <details>
          <summary className="cursor-pointer">{text.whoMark}</summary>
          <div className="pt-2">
            <AudienceField
              key={keyOf(info)}
              value={info}
              groups={gm.groups}
              inheritLabel={text.everyone}
              save={(value) => setAtlasMarkAudience(mark.id, value)}
            />
          </div>
        </details>
      )}
      {inner && (
        <details>
          <summary className="cursor-pointer">{text.whoMap}</summary>
          <div className="pt-2">
            <AudienceField
              key={keyOf(inner[1])}
              value={inner[1]}
              groups={gm.groups}
              inheritLabel={text.everyoneMap}
              save={(value) => setAtlasMapAudience(inner[0], value)}
            />
          </div>
        </details>
      )}
    </div>
  );
}

function Discover({ atlas, mark, worldId, gm }: Omit<Props, "worldSlug">) {
  const { run, error, pending } = useEditorRun();
  const { info, playthrough } = gm;
  const audience = info.marks[mark.id];
  if (!audience) return null;
  if (!playthrough) return <p className="text-wiki-muted text-xs">{text.noPlaythrough}</p>;

  const inner = Object.values(info.maps).find((map) => map.mark === mark.id);
  const direct = audience.visibility === "custom" && audience.visibleTo.includes(playthrough.id);
  const hiddenMap = audience.seen ? hiddenMapOf(atlas, info, mark.id) : null;
  const toggle = (on: boolean) =>
    void run(() =>
      discoverAtlasMark({ worldId, markId: mark.id, playthroughId: playthrough.id, on }),
    );

  return (
    <div className="flex flex-col gap-1">
      {audience.visibility === "all" ? (
        <p>{text.seenByAll}</p>
      ) : audience.seen && !direct ? (
        <p>{text.seen(playthrough.name)}</p>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() => toggle(!direct)}
          className={`btn btn-sm ${direct ? "" : "btn-primary"}`}
        >
          {direct ? text.conceal(playthrough.name) : text.discover(playthrough.name)}
        </button>
      )}
      {!audience.seen && inner && !inner.seen && (
        <p className="text-wiki-muted text-xs">{text.withMap}</p>
      )}
      {!audience.seen && inner?.seen && (
        <p className="text-wiki-muted text-xs">{text.mapStillShown}</p>
      )}
      {hiddenMap && <p className="text-wiki-muted text-xs">{text.hiddenMap(hiddenMap)}</p>}
      <ErrorLine message={error} />
    </div>
  );
}
