"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { FolderPlusIcon } from "@/components/icons/folder-plus";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { GraphIcon } from "@/components/icons/graph";
import { HouseSimpleIcon } from "@/components/icons/house-simple";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { SidebarSimpleIcon } from "@/components/icons/sidebar-simple";
import { SlidersHorizontalIcon } from "@/components/icons/sliders-horizontal";
import { XIcon } from "@/components/icons/x";
import { CreatePageForm } from "@/components/pages/lazy-tools";
import { PageTree } from "@/components/pages/page-tree";
import { IconButton, Menu, menuIconTrigger, MenuLabel } from "@/components/shell/ui";
import { es } from "@/i18n/es";
import { isPagePath } from "@/lib/page-path";
import type { Card } from "@/lib/panels/cards";
import { parsePanelHref, samePanel } from "@/lib/panels/routes";
import { isSheet, isWideScreen } from "@/lib/panels/sections";
import { startCardDrag } from "@/lib/panels/drag";
import { fold, sortTree } from "@/lib/panels/sort";
import type { TemplateRef } from "@/lib/panels/card-types";
import type { TreeNode } from "@/server/queries/pages";
import { CardThumb, KIND_ICONS } from "./card-icon";
import { CardRow } from "./card-row";
import { useWorkspace } from "./workspace";

export type ListPanelProps = {
  /** null: quien mira no crea páginas. */
  create: {
    worldId: string;
    templates: TemplateRef[];
  } | null;
};

// Solo la usa el GM: quien lee no la baja (T8)
const CreateBar = dynamic(() => import("./create-bar").then((module) => module.CreateBar));

const NO_PAGES: TreeNode[] = [];
const MAX_FLAT = 200; // con cientos de entradas, la lista plana se corta y avisa

/** La lista de la izquierda: el mismo lugar para todos los apartados, con distinto recorte. */
export function ListPanel({ create }: ListPanelProps) {
  const { state, update, isHome, main, worldSlug } = useWorkspace();
  // En el inicio y en las pantallas de Personajes, Mundo y Mazmorras la lista va achicada (ahí ya está todo) salvo que la
  // abran a propósito
  const wide = isHome || (state.side.length === 0 && isWideScreen(worldSlug, main));
  const onSheet = isSheet(worldSlug, main);
  const list = onSheet ? state.sheetList : wide && state.list !== true ? false : state.list;
  const shown = list === null ? "md:hidden wide:flex" : list ? "md:flex" : "md:hidden";
  const strip = list === null ? "md:flex wide:hidden" : list ? "md:hidden" : "md:flex";
  const toggle = (list: boolean) =>
    update((before) => (onSheet ? { ...before, sheetList: list } : { ...before, list }));
  return (
    <>
      <MobileSheet>
        <List create={create} onCollapse={() => toggle(false)} shown={shown} />
      </MobileSheet>
      <Strip className={strip} onExpand={() => toggle(true)} />
    </>
  );
}

/** En PC es una columna; en el celular sube desde abajo. Es un solo árbol: no se dibuja dos veces. */
function MobileSheet({ children }: { children: React.ReactNode }) {
  const { sheet, setSheet } = useWorkspace();
  return (
    <>
      {sheet === "list" && (
        <div
          aria-hidden
          onClick={() => setSheet(null)}
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
        />
      )}
      {children}
    </>
  );
}

function List({
  create,
  onCollapse,
  shown,
}: ListPanelProps & { onCollapse: () => void; shown: string }) {
  const { worldSlug, main, isHome, state, update, open, home, goHome, cards, sections, ...ws } =
    useWorkspace();
  const { menu } = ws;
  const tree = menu?.tree ?? NO_PAGES;
  const [query, setQuery] = useState("");
  const [width, setWidth] = useListWidth();
  const [kinds, setKinds] = useState<ReadonlySet<Card["kind"]>>(new Set());
  const [creating, setCreating] = useState(false);
  const section = sections.find((one) => one.id === ws.section) ?? sections[0];
  const isWiki = !section || section.id === "wiki";
  const needle = fold(query.trim());
  const hit = (card: Card) =>
    (!needle || fold(card.title).includes(needle)) && (kinds.size === 0 || kinds.has(card.kind));

  // El orden de la lista: «Recientes» mira lo último que abrió esta persona
  const { sort, recents } = state;
  const sortedTree = useMemo(() => {
    const rank = (id: string) => {
      const index = recents.findIndex((item) => isPagePath(item.href, worldSlug, id));
      return index < 0 ? recents.length : index;
    };
    return sortTree(tree, sort, rank);
  }, [tree, sort, recents, worldSlug]);
  const openPaths = useMemo(() => {
    const all = isHome ? [] : [main, ...state.side];
    const active = all[state.active];
    return [active ?? "", ...all.filter((href) => href !== active)].map(
      (href) => href.split(/[?#]/)[0] ?? "",
    );
  }, [isHome, main, state.side, state.active]);

  const flat = needle !== "" || kinds.size > 0;
  const found =
    isWiki && flat
      ? cards.filter((card) => !card.tool && !card.apart && card.kind !== "sheet" && hit(card))
      : [];
  if (sort === "az") found.sort((a, b) => a.title.localeCompare(b.title, "es"));
  const available = [
    ...new Set(cards.filter((card) => !card.tool && !card.apart).map((card) => card.kind)),
  ];
  const graph = `${home}/grafo`;
  const wikiHome = `${home}/wiki`;

  return (
    <aside
      aria-label={es.shell.navigation}
      data-mobile-sheet="list"
      tabIndex={-1}
      style={{ "--list-w": `${width}px` } as React.CSSProperties}
      className={`outline-none md:bg-wiki-glass max-md:bg-wiki-glass-strong md:border-wiki-glass-line flex-col md:relative md:z-20 md:w-[var(--list-w)] md:shrink-0 md:rounded-[var(--wiki-radius-panel)] md:border ${shown} ${
        ws.sheet === "list"
          ? "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-50 max-md:flex max-md:h-[80dvh] max-md:rounded-t-2xl"
          : "max-md:hidden"
      }`}
    >
      <WidthHandle width={width} setWidth={setWidth} />
      <div className="flex h-14 shrink-0 items-center pr-1.5 pl-3.5 md:hidden">
        <h2 className="font-display text-wiki-title flex-1 truncate text-[19px] font-bold">
          {section?.title ?? es.panels.sections.wiki}
        </h2>
        <IconButton
          icon={XIcon}
          label={es.shell.closeMenu}
          small
          className="md:hidden"
          onClick={() => ws.setSheet(null)}
        />
      </div>

      <div className="flex shrink-0 items-center gap-1 px-2 pb-2 md:pt-2">
        <div className="bg-wiki-bg border-wiki-border/70 focus-within:border-[var(--wiki-focus)] rounded-wiki text-wiki-muted flex h-11 min-w-0 flex-1 items-center gap-2 border pr-0.5 pl-2.5 md:h-[34px]">
          <MagnifyingGlassIcon size={16} className="shrink-0" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && setQuery("")}
            placeholder={es.panels.filter}
            aria-label={es.panels.filterLabel}
            className="text-wiki-text placeholder:text-wiki-muted min-w-0 flex-1 bg-transparent outline-none"
          />
          {isWiki && (
            <Menu
              label={es.panels.sortAndFilter}
              align="right-then-left"
              keepOpen
              width="w-72"
              trigger={<SlidersHorizontalIcon size={18} />}
              triggerClass={`${menuIconTrigger()} ${
                kinds.size > 0 || sort !== "manual" ? "!text-wiki-accent" : ""
              }`}
            >
              <MenuLabel>{es.panels.sort}</MenuLabel>
              <div className="bg-wiki-bg rounded-wiki mx-1 flex p-0.5">
                {(["manual", "az", "recent"] as const).map((one) => (
                  <button
                    key={one}
                    type="button"
                    aria-pressed={sort === one}
                    onClick={() => update((before) => ({ ...before, sort: one }))}
                    className="text-wiki-muted aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text min-h-10 flex-1 rounded text-center aria-pressed:font-semibold md:min-h-8"
                  >
                    {es.panels.sorts[one]}
                  </button>
                ))}
              </div>
              <MenuLabel>{es.panels.show}</MenuLabel>
              <div className="flex flex-wrap gap-1 px-1 pb-1">
                {available.map((kind) => {
                  const Icon = KIND_ICONS[kind];
                  return (
                    <button
                      key={kind}
                      type="button"
                      aria-pressed={kinds.has(kind)}
                      onClick={() => {
                        const next = new Set(kinds);
                        if (!next.delete(kind)) next.add(kind);
                        setKinds(next);
                      }}
                      className="bg-wiki-hover aria-pressed:bg-wiki-selected aria-pressed:ring-wiki-accent flex min-h-10 items-center gap-1.5 rounded px-2 text-[13.5px] aria-pressed:ring-1 md:min-h-7"
                    >
                      <Icon size={15} className="text-wiki-muted" />
                      {es.panels.kinds[kind]}
                    </button>
                  );
                })}
              </div>
              {kinds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setKinds(new Set())}
                  className="bg-wiki-hover rounded-wiki mx-1 mb-1 min-h-10 w-[calc(100%-0.5rem)] font-semibold md:min-h-9"
                >
                  {es.panels.clearFilter}
                </button>
              )}
            </Menu>
          )}
        </div>
        {create && isWiki && (
          <IconButton
            icon={FolderPlusIcon}
            label={es.panels.newFolder}
            small
            onClick={() => setCreating(true)}
          />
        )}
        <IconButton
          icon={SidebarSimpleIcon}
          label={es.panels.collapseList}
          small
          className="max-md:hidden"
          onClick={onCollapse}
        />
      </div>

      {create && creating && (
        <div className="border-wiki-border/70 shrink-0 border-b px-1 pb-2">
          <CreatePageForm
            worldId={create.worldId}
            worldSlug={worldSlug}
            label={es.pages.newPage}
            templates={create.templates}
            startAs="folder"
            onClose={() => setCreating(false)}
          />
        </div>
      )}

      {isWiki && (
        <div className="border-wiki-border/70 shrink-0 border-b px-2 pb-1.5">
          <button
            type="button"
            onClick={goHome}
            aria-current={isHome ? "page" : undefined}
            className={quickRow}
          >
            <HouseSimpleIcon size={18} /> {es.panels.worldHome}
          </button>
          <Link
            href={wikiHome}
            onClick={() => ws.setSheet(null)}
            aria-current={
              !isHome && [main, ...state.side].some((href) => samePanel(worldSlug, href, wikiHome))
                ? "page"
                : undefined
            }
            className={quickRow}
          >
            <BookOpenTextIcon size={18} /> {es.wikiHome.card}
          </Link>
          <Link
            href={graph}
            onClick={() => ws.setSheet(null)}
            aria-current={
              !isHome && [main, ...state.side].some((href) => samePanel(worldSlug, href, graph))
                ? "page"
                : undefined
            }
            className={quickRow}
          >
            <GraphIcon size={18} /> {es.panels.graph}
          </Link>
        </div>
      )}

      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-1.5 pb-3 text-[15px]"
        onClick={(event) => {
          if ((event.target as Element).closest("a[href]")) ws.setSheet(null);
        }}
      >
        {isWiki ? (
          <nav aria-label={es.pages.treeTitle}>
            {!menu ? (
              <MenuPending failed={ws.menuFailed} onRetry={ws.retryMenu} />
            ) : flat ? (
              found.length > 0 ? (
                <>
                  {found.slice(0, MAX_FLAT).map((card) => (
                    <CardRow
                      key={card.href}
                      card={card}
                      note={card.note ?? es.panels.kinds[card.kind]}
                    />
                  ))}
                  {found.length > MAX_FLAT && (
                    <Nothing>{es.panels.more(found.length - MAX_FLAT)}</Nothing>
                  )}
                </>
              ) : (
                <Nothing>{needle ? es.panels.noMatch(query.trim()) : es.panels.noKind}</Nothing>
              )
            ) : (
              <PageTree
                nodes={sortedTree}
                loose={menu.loose}
                worldSlug={worldSlug}
                worldId={create?.worldId}
                isGm={create !== null}
                open={openPaths}
                sorted={sort !== "manual"}
                onOpenBeside={(href) => open(href, "beside")}
              />
            )}
          </nav>
        ) : (
          <nav aria-label={section.title}>
            <Groups groups={section.groups} hit={hit} query={query.trim()} />
          </nav>
        )}
      </div>

      {create && isWiki && (
        <CreateBar worldId={create.worldId} worldSlug={worldSlug} templates={create.templates} />
      )}
    </aside>
  );
}

function Groups({
  groups,
  hit,
  query,
}: {
  groups: { title: string; cards: Card[]; folder?: boolean }[];
  hit: (card: Card) => boolean;
  query: string;
}) {
  const visible = groups
    .map((group) => ({ ...group, cards: group.cards.filter(hit) }))
    .filter((group) => group.cards.length > 0);
  if (visible.length === 0)
    return <Nothing>{query ? es.panels.noMatch(query) : es.panels.empty}</Nothing>;
  return visible.map((group) =>
    group.folder ? (
      // Carpeta: cerrada, salvo que se esté buscando (así se ve lo que coincide)
      <details key={group.title} open={query !== ""} className="group">
        <summary className="text-wiki-muted hover:text-wiki-text flex cursor-pointer list-none items-center gap-1.5 px-2 pt-2.5 pb-1 text-[12.5px] font-semibold [&::-webkit-details-marker]:hidden">
          <CaretRightIcon size={12} className="transition-transform group-open:rotate-90" />
          {group.title}
        </summary>
        {group.cards.map((card) => (
          <CardRow key={card.href} card={card} />
        ))}
      </details>
    ) : (
      <section key={group.title} aria-label={group.title}>
        <h3 className="text-wiki-muted px-2 pt-2.5 pb-1 text-[12.5px] font-semibold">
          {group.title}
        </h3>
        {group.cards.map((card) => (
          <CardRow key={card.href} card={card} />
        ))}
      </section>
    ),
  );
}

const quickRow =
  "text-wiki-text/85 hover:bg-wiki-hover rounded-wiki [&>svg]:text-wiki-muted aria-[current=page]:[&>svg]:text-wiki-accent aria-[current=page]:text-wiki-text flex min-h-11 w-full items-center gap-2.5 px-2 text-left aria-[current=page]:font-semibold md:min-h-8";

const Nothing = ({ children }: { children: React.ReactNode }) => (
  <p className="text-wiki-muted px-2 py-3.5 text-sm">{children}</p>
);

/** El menú llega después de la página: mientras, renglones grises; si falla, se puede pedir de nuevo. */
function MenuPending({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  if (failed)
    return (
      <div role="alert" className="text-wiki-muted px-2 py-3.5 text-sm">
        <p>{es.panels.menuFailed}</p>
        <button type="button" onClick={onRetry} className="text-wiki-link min-h-10 hover:underline">
          {es.panels.menuRetry}
        </button>
      </div>
    );
  return (
    <div role="status" aria-label={es.panels.menuLoading} className="flex flex-col gap-2 px-2 py-2">
      {["w-3/4", "w-1/2", "w-2/3", "w-3/5", "w-1/2"].map((width, index) => (
        <div key={index} className={`bg-wiki-hover h-6 animate-pulse rounded ${width}`} />
      ))}
    </div>
  );
}

/** La lista achicada: una tira con el inicio, lo abierto y lo último. */
function Strip({ className, onExpand }: { className: string; onExpand: () => void }) {
  const { worldSlug, home, goHome, main, isHome, state, card } = useWorkspace();
  const openNow = isHome ? [] : [main, ...state.side];
  const seen = new Set<string>();
  const items = [...openNow, ...state.recents.map((item) => item.href)].flatMap((href) => {
    const route = parsePanelHref(worldSlug, href);
    const found = card(href);
    if (!route || !found || found.tool || seen.has(route.key)) return [];
    seen.add(route.key);
    return [found];
  });
  return (
    <aside
      aria-label={es.panels.listStrip}
      className={`bg-wiki-glass border-wiki-glass-line hidden w-13 shrink-0 flex-col items-center gap-1 overflow-y-auto rounded-[var(--wiki-radius-panel)] border py-1 ${className}`}
    >
      <IconButton icon={SidebarSimpleIcon} label={es.panels.expandList} onClick={onExpand} />
      <hr className="border-wiki-border my-0.5 w-6" />
      <IconButton icon={HouseSimpleIcon} label={es.panels.worldHome} onClick={goHome} />
      <Link
        href={`${home}/grafo`}
        aria-label={es.panels.graph}
        title={es.panels.graph}
        className={menuIconTrigger()}
      >
        <GraphIcon size={20} />
      </Link>
      <hr className="border-wiki-border my-0.5 w-6" />
      {items.slice(0, 12).map((one) => (
        <Link
          key={one.href}
          href={one.href}
          aria-label={one.title}
          title={one.title}
          onDragStart={(event) => startCardDrag(event, one.href)}
          className={`hover:bg-wiki-hover rounded-wiki p-1 ${
            openNow.some((href) => samePanel(worldSlug, href, one.href))
              ? "ring-wiki-accent ring-2 ring-inset"
              : ""
          }`}
        >
          <CardThumb card={one} worldSlug={worldSlug} size={32} />
        </Link>
      ))}
    </aside>
  );
}

const WIDTH_KEY = "wiki:list-width";
const MIN_LIST = 200;
const MAX_LIST = 560;
const DEFAULT_LIST = 256;

const clampWidth = (value: number) => Math.min(MAX_LIST, Math.max(MIN_LIST, Math.round(value)));

// El ancho de la lista se recuerda en este navegador: los árboles muy anidados (lo importado) necesitan más sitio
function useListWidth() {
  const [width, setWidthState] = useState(DEFAULT_LIST);
  useEffect(() => {
    const saved = Number(window.localStorage.getItem(WIDTH_KEY));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leer lo guardado solo es posible en el navegador
    if (saved) setWidthState(clampWidth(saved));
  }, []);
  const setWidth = (value: number) => {
    const next = clampWidth(value);
    setWidthState(next);
    window.localStorage.setItem(WIDTH_KEY, String(next));
  };
  return [width, setWidth] as const;
}

function WidthHandle({ width, setWidth }: { width: number; setWidth: (value: number) => void }) {
  const last = useRef<number | null>(null);
  const current = useRef(width);
  useEffect(() => {
    current.current = width;
  }, [width]);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={es.panels.resizeList}
      aria-valuenow={width}
      aria-valuemin={MIN_LIST}
      aria-valuemax={MAX_LIST}
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") setWidth(current.current - 24);
        else if (event.key === "ArrowRight") setWidth(current.current + 24);
        else return;
        event.preventDefault();
      }}
      onPointerDown={(event) => {
        last.current = event.clientX;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (last.current === null) return;
        setWidth(current.current + event.clientX - last.current);
        last.current = event.clientX;
      }}
      onPointerUp={() => {
        last.current = null;
      }}
      onPointerCancel={() => {
        last.current = null;
      }}
      className="hover:bg-wiki-accent/40 focus-visible:bg-wiki-accent/60 absolute inset-y-0 -right-1 z-10 hidden w-2 cursor-col-resize touch-none rounded md:block"
    />
  );
}
