import { FileTextIcon } from "@/components/icons/file-text";
import { WarningIcon } from "@/components/icons/warning";
import Link from "next/link";
import { es } from "@/i18n/es";
import type { BacklinkGroup } from "@/server/queries/links";
import { pageHref } from "@/lib/page-path";
import { PageIconView } from "@/components/pages/page-icon-view";
import { hasPageIcon } from "@/lib/theme/page-icon";

const MAX_SNIPPET = 200;

const shorten = (text: string) =>
  text.length > MAX_SNIPPET ? `${text.slice(0, MAX_SNIPPET - 1)}…` : text;

// "Páginas que mencionan esto" al final de cada página (PG-06, NAV-03). La lista ya llega
// filtrada por la base: solo las menciones cuyo bloque puede ver quien lee.
export function Backlinks({ groups, worldSlug }: { groups: BacklinkGroup[]; worldSlug: string }) {
  return (
    <section
      aria-labelledby="backlinks-title"
      className="border-wiki-border flex flex-col gap-2 border-t pt-4"
    >
      <h2 id="backlinks-title" className="text-lg font-bold">
        {es.mentions.backlinksTitle}
      </h2>
      {groups.length === 0 ? (
        <p className="text-wiki-muted text-sm">{es.mentions.backlinksEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {groups.map((group) => (
            <li key={group.pageId} className="flex flex-col gap-1">
              <Link
                href={pageHref(worldSlug, group.pageId, group.title)}
                data-mention-id={group.pageId}
                className="text-wiki-link flex items-center gap-2 font-bold hover:underline"
              >
                {hasPageIcon(group.icon) ? (
                  <PageIconView icon={group.icon} worldSlug={worldSlug} />
                ) : (
                  <FileTextIcon size={14} />
                )}
                {group.title}
              </Link>
              {group.mentions.map((mention, index) => (
                <p
                  key={mention.blockId ?? `relation-${index}`}
                  className="text-wiki-muted border-wiki-border flex gap-2 border-l-2 pl-3 text-sm"
                >
                  <span className="min-w-0 flex-1">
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
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
