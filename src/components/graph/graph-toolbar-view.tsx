"use client";

import Link from "next/link";
import { es } from "@/i18n/es";
import { graphHref, type GraphParams } from "@/lib/graph/params";
import { GRAPH_MAX_HOPS, type GraphCollection, type GraphEdgeKind } from "@/lib/graph/types";

// La barra de filtros del grafo (F10a). Colección, saltos y «sin conexiones» viven en la URL, así que son
// enlaces: el servidor vuelve a armar el grafo. Solo los tipos de arista y el cambio grafo/lista son
// estado del navegador y salen por callbacks (por eso la vista no usa hooks y se prueba con
// `renderToStaticMarkup`).

type Mode = "graph" | "list";

type Props = {
  worldSlug: string;
  params: GraphParams;
  collections: GraphCollection[];
  enabledKinds: ReadonlySet<GraphEdgeKind>;
  mode: Mode;
  onToggleKind(kind: GraphEdgeKind): void;
  onModeChange(mode: Mode): void;
  /** Herramientas del GM (escritorio, sin «Ver como…»): «Conectar» y «Soltar todos». */
  canEdit?: boolean;
  connectMode?: boolean;
  onToggleConnect?(): void;
  onUnpinAll?(): void;
};

const HOPS = Array.from({ length: GRAPH_MAX_HOPS }, (_, index) => (index + 1) as 1 | 2 | 3);

const KINDS: { kind: GraphEdgeKind; label: string }[] = [
  { kind: "mention", label: es.graph.kindMention },
  { kind: "relation", label: es.graph.kindRelation },
  { kind: "manual", label: es.graph.kindManual },
];

const chipClass = (active: boolean) =>
  `rounded-wiki border px-2 py-1 text-sm hover:underline ${
    active
      ? "border-wiki-accent bg-wiki-panel text-wiki-accent font-bold"
      : "border-wiki-border text-wiki-link"
  }`;

export function GraphToolbarView({
  worldSlug,
  params,
  collections,
  enabledKinds,
  mode,
  onToggleKind,
  onModeChange,
  canEdit = false,
  connectMode = false,
  onToggleConnect,
  onUnpinAll,
}: Props) {
  const toggleCollection = (id: string): string[] =>
    params.collectionIds.includes(id)
      ? params.collectionIds.filter((current) => current !== id)
      : [...params.collectionIds, id];

  return (
    <div
      role="group"
      aria-label={es.graph.toolbarLabel}
      className="wiki-surface rounded-wiki border-wiki-border flex flex-col gap-3 border p-3"
    >
      {collections.length > 0 && (
        <div className="flex flex-col gap-1">
          <span id="graph-collections-label" className="text-wiki-muted text-xs font-bold">
            {es.graph.collections}
          </span>
          <div
            role="group"
            aria-labelledby="graph-collections-label"
            className="flex flex-wrap gap-2"
          >
            <Link
              href={graphHref(worldSlug, { ...params, collectionIds: [] })}
              aria-current={params.collectionIds.length === 0 ? "true" : undefined}
              className={chipClass(params.collectionIds.length === 0)}
            >
              {es.graph.allCollections}
            </Link>
            {collections.map((collection) => (
              <Link
                key={collection.id}
                href={graphHref(worldSlug, {
                  ...params,
                  collectionIds: toggleCollection(collection.id),
                })}
                aria-current={params.collectionIds.includes(collection.id) ? "true" : undefined}
                className={chipClass(params.collectionIds.includes(collection.id))}
              >
                {collection.name}{" "}
                <span className="text-wiki-muted font-normal">{collection.count}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {params.focus && (
        <div className="flex flex-col gap-1">
          <span id="graph-hops-label" className="text-wiki-muted text-xs font-bold">
            {es.graph.hops}
          </span>
          <div role="group" aria-labelledby="graph-hops-label" className="flex flex-wrap gap-2">
            {HOPS.map((hops) => (
              <Link
                key={hops}
                href={graphHref(worldSlug, { ...params, hops })}
                aria-current={params.hops === hops ? "true" : undefined}
                className={chipClass(params.hops === hops)}
              >
                {es.graph.hopsOption(hops)}
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <legend className="sr-only">{es.graph.connections}</legend>
          {KINDS.map(({ kind, label }) => (
            <label key={kind} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={enabledKinds.has(kind)}
                onChange={() => onToggleKind(kind)}
              />
              {label}
            </label>
          ))}
        </fieldset>

        <Link
          href={graphHref(worldSlug, { ...params, orphans: !params.orphans })}
          aria-current={params.orphans ? "true" : undefined}
          className={chipClass(params.orphans)}
        >
          {es.graph.showOrphans}
        </Link>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={connectMode}
              title={es.graph.connectHint}
              onClick={onToggleConnect}
              className={chipClass(connectMode)}
            >
              {es.graph.connect}
            </button>
            <button type="button" onClick={onUnpinAll} className={chipClass(false)}>
              {es.graph.unpinAll}
            </button>
          </div>
        )}

        <label className="ml-auto flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            role="switch"
            checked={mode === "list"}
            onChange={(event) => onModeChange(event.target.checked ? "list" : "graph")}
          />
          {es.graph.viewAsList}
        </label>
      </div>
    </div>
  );
}
