import Link from "next/link";
import { FileTextIcon } from "@/components/icons/file-text";
import { WarningIcon } from "@/components/icons/warning";
import { PageIconView } from "@/components/pages/page-icon-view";
import { es } from "@/i18n/es";
import { pageHref } from "@/lib/page-path";
import { hasPageIcon } from "@/lib/theme/page-icon";
import type { BacklinkGroup } from "@/server/queries/links";

const MAX_SNIPPET = 200;

const shorten = (text: string) =>
  text.length > MAX_SNIPPET ? `${text.slice(0, MAX_SNIPPET - 1)}…` : text;

// "Páginas que mencionan esto" al final de cada página (PG-06, NAV-03). La lista ya llega
// filtrada por la base: solo las menciones cuyo bloque puede ver quien lee. Sin ninguna, no se dibuja.
export function Backlinks({ groups, worldSlug }: { groups: BacklinkGroup[]; worldSlug: string }) {
  if (groups.length === 0) return null;
  return (
    <section aria-label={es.mentions.backlinksTitle} className="flex flex-col gap-1">
      <h2 className="t-label">{es.mentions.backlinksTitle}</h2>
      <ul className="divide-wiki-line divide-y">
        {groups.map((group) => (
          <li
            key={group.pageId}
            className="flex flex-col gap-x-4 py-1.5 pane-md:flex-row pane-md:items-baseline"
          >
            <Link
              href={pageHref(worldSlug, group.pageId, group.title)}
              data-mention-id={group.pageId}
              className="text-wiki-link flex min-w-0 items-center gap-2 font-semibold hover:underline pane-md:w-52 pane-md:shrink-0 pointer-coarse:min-h-11"
            >
              {hasPageIcon(group.icon) ? (
                <PageIconView icon={group.icon} worldSlug={worldSlug} />
              ) : (
                <FileTextIcon size={14} className="shrink-0" />
              )}
              <span className="min-w-0 break-words">{group.title}</span>
            </Link>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {group.mentions.map((mention, index) => (
                <p
                  key={mention.blockId ?? `relation-${index}`}
                  className="text-wiki-muted flex gap-2 text-sm"
                >
                  <span className="min-w-0 flex-1 break-words">
                    {mention.blockId
                      ? shorten(mention.snippet)
                      : es.mentions.viaRelation(mention.snippet)}
                  </span>
                  {/* R-02: lo ves por otro de tus personajes, no por el activo */}
                  {!mention.knownByActive && (
                    <WarningIcon
                      size={14}
                      className="mt-0.5 shrink-0 text-[var(--vis-unknown)]"
                      aria-label={es.pages.unknownBanner}
                    />
                  )}
                </p>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
