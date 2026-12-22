"use client";

import Link from "next/link";
import { type ReactNode, useSyncExternalStore } from "react";
import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { FileTextIcon } from "@/components/icons/file-text";
import { FolderIcon } from "@/components/icons/folder";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { TableIcon } from "@/components/icons/table";
import { WarningIcon } from "@/components/icons/warning";
import { CardThumb } from "@/components/panels/card-icon";
import { es } from "@/i18n/es";
import type { Visibility } from "@/server/queries/pages";

const t = es.folderContents;

export type FolderItem = {
  id: string;
  title: string;
  href: string;
  kind: "page" | "folder" | "collection";
  icon: string | null;
  image: string | null;
  /** Cuántas páginas tiene adentro, de las que ve quien mira. */
  inside: number;
  /** Solo le llegan al GM. */
  visibility: Visibility | null;
  updatedAt: string | null;
  unknown: boolean;
};

const VIEWS = ["gallery", "table"] as const;
export type FolderView = (typeof VIEWS)[number];
const VIEW_ICONS = { gallery: SquaresFourIcon, table: TableIcon };

// La vista elegida vale para todas las carpetas de este dispositivo
const KEY = "wiki:folder-view";
const CHANGED = "wiki:folder-view-changed";
let unsaved: string | null = null; // navegador sin almacenamiento: dura lo que dure la pestaña

function readView(): FolderView {
  try {
    unsaved = localStorage.getItem(KEY);
  } catch {}
  return unsaved === "table" ? "table" : "gallery";
}
function saveView(view: FolderView) {
  unsaved = view;
  try {
    localStorage.setItem(KEY, view);
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

type Props = {
  worldSlug: string;
  title: string;
  items: FolderItem[];
  /** El GM editando: quién ve cada una y cuándo cambió. */
  asGm: boolean;
  /** «Nueva página aquí». */
  action?: ReactNode;
};

/** Lo que hay dentro de una carpeta, como galería o como tabla. */
export function FolderContents(props: Props) {
  const view = useSyncExternalStore(subscribe, readView, (): FolderView => "gallery");
  return <FolderContentsView {...props} view={view} onView={saveView} />;
}

export function FolderContentsView({
  worldSlug,
  title,
  items,
  asGm,
  action,
  view,
  onView,
}: Props & { view: FolderView; onView: (view: FolderView) => void }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="t-label">{title}</h2>
        {items.length > 0 && (
          <span className="text-wiki-muted text-xs tabular-nums">{items.length}</span>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {action}
          {items.length > 0 && (
            <div
              role="group"
              aria-label={t.view}
              className="border-wiki-glass-line rounded-wiki flex border p-0.5"
            >
              {VIEWS.map((one) => {
                const Icon = VIEW_ICONS[one];
                return (
                  <button
                    key={one}
                    type="button"
                    aria-pressed={view === one}
                    onClick={() => onView(one)}
                    className="text-wiki-muted hover:text-wiki-text aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-semibold pointer-coarse:h-11"
                  >
                    <Icon size={15} aria-hidden /> {t.views[one]}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {items.length === 0 ? (
        // El mismo texto para todos: a un jugador no se le dice que adentro hay algo que no ve
        <p className="text-wiki-muted text-sm">{t.empty}</p>
      ) : view === "gallery" ? (
        <Gallery items={items} worldSlug={worldSlug} />
      ) : (
        <Table items={items} worldSlug={worldSlug} asGm={asGm} />
      )}
    </section>
  );
}

const thumb = (item: FolderItem) => ({ kind: item.kind, icon: item.icon });

/** La marca de quién la ve (solo el GM) o de que el personaje no la conoce. */
function Marks({ item }: { item: FolderItem }) {
  return (
    <>
      {item.visibility === "gm" && (
        <EyeSlashIcon
          size={15}
          className="shrink-0 text-[var(--vis-gm)]"
          aria-label={es.pages.badgeGm}
        />
      )}
      {item.visibility === "custom" && (
        <EyeIcon
          size={15}
          className="shrink-0 text-[var(--vis-custom)]"
          aria-label={es.pages.badgeCustom}
        />
      )}
      {item.unknown && (
        <WarningIcon
          size={15}
          className="shrink-0 text-[var(--vis-unknown)]"
          aria-label={es.pages.unknownBanner}
        />
      )}
    </>
  );
}

function Gallery({ items, worldSlug }: { items: FolderItem[]; worldSlug: string }) {
  // Sin ninguna imagen, los huecos altos solo ocupan lugar
  const shape = items.some((item) => item.image) ? "aspect-video" : "aspect-[3/1]";
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(9.5rem,100%),1fr))] gap-2.5 pane-md:grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] pane-md:gap-3">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={item.href}
            className={`bg-wiki-glass text-wiki-text hover:border-wiki-glass-line-strong flex h-full flex-col overflow-hidden rounded-[var(--wiki-radius-panel)] border ${
              item.visibility === "gm"
                ? "border-wiki-gm-line border-dashed"
                : "border-wiki-glass-line"
            }`}
          >
            <span
              aria-hidden
              className={`bg-wiki-control text-wiki-muted grid place-items-center bg-cover bg-center ${shape}`}
              style={item.image ? { backgroundImage: `url("${item.image}")` } : undefined}
            >
              {!item.image &&
                (item.icon ? (
                  <CardThumb card={thumb(item)} worldSlug={worldSlug} size={44} />
                ) : item.kind === "page" ? (
                  <FileTextIcon size={28} />
                ) : (
                  <FolderIcon size={28} />
                ))}
            </span>
            <span className="flex flex-1 items-start gap-2 px-3 pt-2 pb-2.5">
              <span className="min-w-0 flex-1">
                <span className="block leading-tight font-bold break-words">{item.title}</span>
                <span className="text-wiki-muted block text-xs">
                  {t.kinds[item.kind]}
                  {item.inside > 0 && ` · ${es.wikiHome.pages(item.inside)}`}
                </span>
              </span>
              <span className="mt-0.5 flex gap-1">
                <Marks item={item} />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const date = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeZone: "UTC" });
const audience = (visibility: Visibility | null) =>
  visibility === "gm"
    ? es.pages.badgeGm
    : visibility === "custom"
      ? es.pages.badgeCustom
      : visibility === "private"
        ? es.pageHeader.badgePrivate
        : es.pageHeader.badgeAll;

function Table({
  items,
  worldSlug,
  asGm,
}: {
  items: FolderItem[];
  worldSlug: string;
  asGm: boolean;
}) {
  const head = "t-label px-3 py-2 text-left whitespace-nowrap";
  const cell = "text-wiki-muted px-3 py-1.5 whitespace-nowrap";
  // En un panel angosto quedan el nombre y el tipo: así la tabla nunca se desplaza de costado
  const wide = "hidden pane-md:table-cell";
  return (
    <div className="wiki-glass overflow-hidden">
      <table className="w-full table-auto text-sm">
        <thead>
          <tr className="border-wiki-line border-b">
            <th scope="col" className={`${head} w-full`}>
              {t.columns.name}
            </th>
            <th scope="col" className={head}>
              {t.columns.kind}
            </th>
            <th scope="col" className={`${head} ${wide}`}>
              {t.columns.inside}
            </th>
            {asGm && (
              <>
                <th scope="col" className={`${head} ${wide}`}>
                  {t.columns.audience}
                </th>
                <th scope="col" className={`${head} ${wide}`}>
                  {t.columns.updated}
                </th>
              </>
            )}
          </tr>
        </thead>
        <tbody className="divide-wiki-line divide-y">
          {items.map((item) => (
            <tr key={item.id} className="hover:bg-wiki-hover">
              <th scope="row" className="max-w-0 p-0 text-left font-semibold">
                <Link
                  href={item.href}
                  className="flex min-h-10 items-center gap-2 px-3 py-1 pointer-coarse:min-h-11"
                >
                  {item.image ? (
                    <span
                      aria-hidden
                      className="size-7 shrink-0 rounded bg-cover bg-center"
                      style={{ backgroundImage: `url("${item.image}")` }}
                    />
                  ) : (
                    <CardThumb card={thumb(item)} worldSlug={worldSlug} />
                  )}
                  <span className="min-w-0 truncate" title={item.title}>
                    {item.title}
                  </span>
                  <Marks item={item} />
                </Link>
              </th>
              <td className={cell}>{t.kinds[item.kind]}</td>
              <td className={`${cell} ${wide}`}>
                {item.inside > 0 ? es.wikiHome.pages(item.inside) : "—"}
              </td>
              {asGm && (
                <>
                  <td className={`${cell} ${wide}`}>{audience(item.visibility)}</td>
                  <td className={`${cell} ${wide} tabular-nums`}>
                    {item.updatedAt ? date.format(new Date(item.updatedAt)) : "—"}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
