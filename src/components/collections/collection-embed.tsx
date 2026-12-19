"use client";

import { ArrowSquareOutIcon } from "@/components/icons/arrow-square-out";
import { TableIcon } from "@/components/icons/table";
import Link from "next/link";
import { useEffect, useState } from "react";
import { HIDDEN_LABEL } from "@/lib/blocks/rich-text";
import { es } from "@/i18n/es";
import { type CollectionEmbedData, loadCollectionEmbed } from "@/server/actions/collections";
import { CollectionView } from "./collection-view";
import { pageHref } from "@/lib/page-path";
import { PageIconView } from "@/components/pages/page-icon-view";
import { hasPageIcon } from "@/lib/theme/page-icon";

// Bloque "vista de colección" (ED-09): una tabla o galería de una colección dentro de otra
// página. Se pide al servidor con la sesión de quien lee: si no ve la carpeta de la colección,
// solo aparece ??? (como una mención oculta). Aquí no se edita: se abre la colección para eso.
export function CollectionEmbed({
  worldSlug,
  collectionId,
  viewId,
  onPickView,
}: {
  worldSlug: string;
  collectionId: string;
  viewId: string | null;
  /** En el editor del GM: elegir con qué vista guardada empieza el bloque. */
  onPickView?: (viewId: string | null) => void;
}) {
  const [state, setState] = useState<
    { status: "loading" } | { status: "hidden" } | { status: "ready"; embed: CollectionEmbedData }
  >({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    loadCollectionEmbed(worldSlug, collectionId)
      .catch(() => null)
      .then((embed) => {
        if (!cancelled) setState(embed ? { status: "ready", embed } : { status: "hidden" });
      });
    return () => {
      cancelled = true;
    };
  }, [worldSlug, collectionId]);

  if (state.status === "loading") {
    return <p className="text-wiki-muted p-3 text-sm">{es.mentions.previewLoading}</p>;
  }
  if (state.status === "hidden") {
    return (
      <p className="border-wiki-border text-wiki-muted rounded-wiki flex items-center gap-2 border border-dashed p-3 text-sm">
        <TableIcon size={14} /> <span className="mention mention-hidden">{HIDDEN_LABEL}</span>
        {es.collections.embedHidden}
      </p>
    );
  }
  const { data, images } = state.embed;
  return (
    <div className="border-wiki-border rounded-wiki flex flex-col gap-2 border p-3">
      <Link
        href={pageHref(worldSlug, data.rootPageId, data.title)}
        className="text-wiki-accent flex items-center gap-2 self-start font-bold hover:underline"
      >
        {hasPageIcon(data.icon) ? (
          <PageIconView icon={data.icon} worldSlug={worldSlug} />
        ) : (
          <TableIcon size={16} />
        )}
        {data.title}
        <ArrowSquareOutIcon size={12} aria-label={es.collections.openCollection} />
      </Link>
      {onPickView && data.views.length > 0 && (
        <label className="text-wiki-muted flex items-center gap-2 text-xs">
          {es.collections.embedView}
          <select
            value={viewId ?? ""}
            onChange={(event) => onPickView(event.target.value || null)}
            className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-0.5 text-sm"
          >
            <option value="">{es.collections.allEntries}</option>
            {data.views.map((view) => (
              <option key={view.id} value={view.id}>
                {view.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <CollectionView
        key={viewId ?? "all"}
        worldId=""
        worldSlug={worldSlug}
        data={data}
        images={images}
        editing={false}
        audiences={null}
        collections={[]}
        initialViewId={viewId}
        embedded
      />
    </div>
  );
}
