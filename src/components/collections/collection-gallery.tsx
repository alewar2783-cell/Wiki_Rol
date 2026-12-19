"use client";

import { EyeIcon } from "@/components/icons/eye";
import { ImageBrokenIcon } from "@/components/icons/image-broken";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { WarningIcon } from "@/components/icons/warning";
import Link from "next/link";
import { es } from "@/i18n/es";
import { type Column, type Entry, groupEntries } from "@/lib/collections/table";
import type { ViewState } from "@/lib/collections/views";
import type { ImageInfo } from "@/server/queries/assets";
import { CellDisplay } from "./table-cell";
import { pageHref } from "@/lib/page-path";
import { PageIconView } from "@/components/pages/page-icon-view";
import { hasPageIcon } from "@/lib/theme/page-icon";

const CARD_WIDTH = { s: "9rem", m: "12rem", l: "16rem" } as const;
const MAX_CARD_PROPERTIES = 3;

/** Las columnas que salen en cada tarjeta: las elegidas o las 3 primeras (sin imágenes). */
export function cardColumnsOf(columns: Column[], state: ViewState): Column[] {
  const chosen = state.cardColumns
    ? state.cardColumns.flatMap((id) => columns.filter((column) => column.id === id))
    : columns.filter((column) => column.type !== "image");
  return chosen.slice(0, MAX_CARD_PROPERTIES);
}

// Vista Galería (DB-08): una tarjeta por entrada con su imagen (la primera pestaña de imagen
// de su Infobox o, si no, la primera columna de imagen) y unas pocas propiedades.
export function CollectionGallery({
  worldSlug,
  columns,
  entries,
  state,
  images,
  editing,
}: {
  worldSlug: string;
  columns: Column[];
  entries: Entry[];
  state: ViewState;
  images: Record<string, ImageInfo>;
  editing: boolean;
}) {
  const shown = cardColumnsOf(columns, state);
  const imageColumns = columns.filter((column) => column.type === "image");
  const groupColumn = columns.find((column) => column.id === state.groupBy);
  const groups = groupColumn
    ? groupEntries(entries, groupColumn, [es.infobox.yes, es.infobox.no])
    : [{ key: "", label: null, entries }];

  const imageOf = (entry: Entry) => {
    const fromCell = imageColumns
      .map((column) => entry.cells[column.id]?.asset_id)
      .find((id): id is string => typeof id === "string");
    const id = entry.cover ?? fromCell;
    return id ? images[id] : undefined;
  };

  if (entries.length === 0) {
    return <p className="text-wiki-muted p-4 text-sm">{es.collections.noMatches}</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <section
          key={group.key}
          aria-label={group.label ?? undefined}
          className="flex flex-col gap-2"
        >
          {groupColumn && (
            <h3 className="text-wiki-accent flex items-center gap-2 font-bold">
              {group.label ?? es.collections.noValueGroup}
              <span className="text-wiki-muted text-xs font-normal">{group.entries.length}</span>
            </h3>
          )}
          <ul
            className="grid gap-3"
            style={{
              gridTemplateColumns: `repeat(auto-fill, minmax(${CARD_WIDTH[state.cardSize]}, 1fr))`,
            }}
          >
            {group.entries.map((entry) => {
              const image = imageOf(entry);
              return (
                <li
                  key={entry.id}
                  className="border-wiki-border bg-wiki-panel rounded-wiki wiki-surface flex flex-col overflow-hidden border"
                >
                  <Link
                    href={pageHref(worldSlug, entry.id, entry.title)}
                    tabIndex={-1}
                    aria-hidden
                    className="bg-wiki-canvas flex aspect-[4/3] items-center justify-center"
                  >
                    {image ? (
                      // eslint-disable-next-line @next/next/no-img-element -- URL firmada que caduca
                      <img
                        src={state.cardSize === "l" ? image.url : image.thumbUrl}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : hasPageIcon(entry.icon) ? (
                      <span className="text-4xl">
                        <PageIconView icon={entry.icon} worldSlug={worldSlug} size="2.5rem" />
                      </span>
                    ) : (
                      <ImageBrokenIcon
                        size={24}
                        className="text-wiki-muted"
                        aria-label={es.collections.noCover}
                      />
                    )}
                  </Link>
                  <div className="flex min-w-0 flex-col gap-1 p-2">
                    <span className="flex min-w-0 items-center gap-1">
                      <Link
                        href={pageHref(worldSlug, entry.id, entry.title)}
                        data-mention-id={entry.id}
                        className="text-wiki-link min-w-0 truncate font-bold hover:underline"
                      >
                        {entry.title}
                      </Link>
                      {editing && entry.visibility === "gm" && (
                        <LockSimpleIcon
                          size={12}
                          className="shrink-0 text-[var(--vis-gm)]"
                          aria-label={es.pages.badgeGm}
                        />
                      )}
                      {editing && entry.visibility === "custom" && (
                        <EyeIcon
                          size={12}
                          className="shrink-0 text-[var(--vis-custom)]"
                          aria-label={es.pages.badgeCustom}
                        />
                      )}
                      {!entry.knownByActive && (
                        <WarningIcon
                          size={12}
                          className="shrink-0 text-[var(--vis-unknown)]"
                          aria-label={es.pages.unknownBanner}
                        />
                      )}
                    </span>
                    {shown.length > 0 && (
                      <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-xs">
                        {shown.map((column) => (
                          <div key={column.id} className="contents">
                            <dt className="text-wiki-muted truncate">{column.label}</dt>
                            <dd className="min-w-0 overflow-hidden whitespace-nowrap">
                              <CellDisplay
                                column={column}
                                value={entry.cells[column.id] ?? null}
                                images={images}
                                worldSlug={worldSlug}
                                entry={entry}
                              />
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
