"use client";

import { FilePlusIcon } from "@/components/icons/file-plus";
import { FileTextIcon } from "@/components/icons/file-text";
import { FolderIcon } from "@/components/icons/folder";
import { ParagraphIcon } from "@/components/icons/paragraph";
import { es } from "@/i18n/es";
import { crumbsLabel, type MentionItem } from "@/lib/links/mentions";
import { PageIconInWorld } from "@/components/pages/page-icon-in-world";
import { hasPageIcon } from "@/lib/theme/page-icon";

// El selector rápido de páginas que aparece al escribir "@" o "[[" (NAV-01). Se maneja con el
// teclado desde el propio bloque (flechas, Enter, Escape) o con el ratón.
export function MentionMenu({
  items,
  query,
  loading,
  selected,
  onPick,
}: {
  items: MentionItem[];
  query: string;
  loading: boolean;
  selected: number;
  onPick: (item: MentionItem) => void;
}) {
  return (
    <div
      role="listbox"
      aria-label={es.mentions.menuTitle}
      className="border-wiki-border bg-wiki-panel rounded-wiki mt-1 w-80 max-w-[calc(100vw-2rem)] border p-1 shadow-lg"
    >
      <p className="text-wiki-muted px-2 py-1 text-xs tracking-wide uppercase">
        {es.mentions.menuTitle}
      </p>
      {items.length === 0 && (
        <p className="text-wiki-muted px-2 py-1 text-sm">
          {loading ? es.mentions.searching : query ? es.mentions.empty : es.mentions.typeToSearch}
        </p>
      )}
      {items.map((item, index) => (
        <button
          key={item.kind === "page" ? item.id : item.kind === "block" ? item.blockId : "create"}
          type="button"
          role="option"
          aria-selected={index === selected}
          // mousedown: elige antes de que el bloque pierda el foco
          onMouseDown={(event) => {
            event.preventDefault();
            onPick(item);
          }}
          className={`rounded-wiki flex w-full items-start gap-2 px-2 py-1 text-left text-sm ${
            index === selected ? "bg-wiki-canvas text-wiki-accent" : "hover:bg-wiki-canvas"
          }`}
        >
          {item.kind === "block" ? (
            <>
              <ParagraphIcon size={14} className="text-wiki-muted mt-0.5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{item.label}</span>
                <span className="text-wiki-muted block truncate text-xs">
                  {es.mentions.inPage(item.pageTitle)}
                </span>
              </span>
            </>
          ) : item.kind === "page" ? (
            <>
              <span className="text-wiki-muted mt-0.5 shrink-0">
                {hasPageIcon(item.icon) ? (
                  <PageIconInWorld icon={item.icon} />
                ) : (
                  <PageIcon folder={item.pageKind === "folder"} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{item.title}</span>
                {(item.crumbs.length > 0 || item.matchedAlias) && (
                  <span className="text-wiki-muted block truncate text-xs">
                    {[
                      item.matchedAlias ? es.mentions.alias(item.matchedAlias) : null,
                      item.crumbs.length > 0 ? crumbsLabel(item.crumbs) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </span>
            </>
          ) : (
            <>
              <FilePlusIcon size={14} className="mt-0.5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{es.mentions.create(item.title)}</span>
                <span className="text-wiki-muted block text-xs">{es.mentions.createHint}</span>
              </span>
            </>
          )}
        </button>
      ))}
      {items.some((item) => item.kind === "page") && (
        <p className="text-wiki-muted px-2 pt-1 text-xs">
          {es.mentions.blockHint} {es.mentions.aliasHint}
        </p>
      )}
    </div>
  );
}

function PageIcon({ folder }: { folder: boolean }) {
  return folder ? <FolderIcon size={14} /> : <FileTextIcon size={14} />;
}
