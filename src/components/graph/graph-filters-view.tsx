"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { es } from "@/i18n/es";
import { FORCE_RANGES, type GraphForces } from "@/lib/graph/forces";
import { graphHref, type GraphParams } from "@/lib/graph/params";
import { GRAPH_MAX_HOPS, type GraphCollection, type GraphEdgeKind } from "@/lib/graph/types";
import type { GraphViewPrefs } from "@/lib/graph/view-prefs";
import { MAX_WEIGHT_FILTER } from "@/lib/graph/weights";

// Los filtros del grafo (F10a), en un menú arriba a la derecha (mockup v3c). Colección, saltos y «sin conexiones» viven en
// la dirección, así que son enlaces: el servidor vuelve a armar el grafo. El resto es del navegador y sale por avisos (por
// eso la vista no usa hooks y se prueba con `renderToStaticMarkup`).

export type GraphMode = "graph" | "list";

type FiltersProps = {
  worldSlug: string;
  params: GraphParams;
  collections: GraphCollection[];
  enabledKinds: ReadonlySet<GraphEdgeKind>;
  onToggleKind(kind: GraphEdgeKind): void;
  prefs: GraphViewPrefs;
  onPrefs(change: Partial<GraphViewPrefs>): void;
  minWeight: number;
  onMinWeight(weight: number): void;
  /** Con demasiadas páginas no hay físicas. */
  physicsAvailable: boolean;
  onRearrange(): void;
  /** En el inicio del mundo las colecciones se filtran sin cambiar de pantalla. */
  onCollections?: ((ids: string[]) => void) | undefined;
};

const HOPS = Array.from({ length: GRAPH_MAX_HOPS }, (_, index) => (index + 1) as 1 | 2 | 3);

const KINDS: { kind: GraphEdgeKind; label: string }[] = [
  { kind: "mention", label: es.graph.kindMention },
  { kind: "relation", label: es.graph.kindRelation },
  { kind: "manual", label: es.graph.kindManual },
];

const FORCES = ["repulsion", "link", "length", "gravity"] as const;

const chipClass = (active: boolean) =>
  `rounded-wiki inline-flex min-h-11 items-center gap-1 border px-2 text-[13px] md:min-h-7 ${
    active
      ? "border-wiki-accent bg-wiki-selected text-wiki-text font-semibold"
      : "border-wiki-border text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text"
  }`;

const buttonClass = (active = false) =>
  `rounded-wiki min-h-11 border px-2.5 text-sm md:min-h-8 ${
    active
      ? "border-wiki-accent bg-wiki-selected text-wiki-text font-semibold"
      : "border-wiki-border bg-wiki-panel hover:bg-wiki-hover"
  }`;

/** Cuántos filtros están puestos (el número del botón). */
export const activeFilters = (
  params: GraphParams,
  enabledKinds: ReadonlySet<GraphEdgeKind>,
  minWeight: number,
) =>
  params.collectionIds.length +
  (KINDS.length - enabledKinds.size) +
  (minWeight > 1 ? 1 : 0) +
  (params.orphans ? 1 : 0);

function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="not-first:border-wiki-line flex flex-col gap-1 not-first:border-t not-first:pt-2.5"
    >
      <span id={id} className="text-wiki-muted text-xs font-semibold">
        {title}
      </span>
      {children}
    </div>
  );
}

function Check({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
  disabled?: boolean;
}) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-7">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-wiki-accent size-4"
      />
      {label}
    </label>
  );
}

export function GraphFiltersView({
  worldSlug,
  params,
  collections,
  enabledKinds,
  onToggleKind,
  prefs,
  onPrefs,
  minWeight,
  onMinWeight,
  physicsAvailable,
  onRearrange,
  onCollections,
}: FiltersProps) {
  const chosen = params.collectionIds;
  const toggled = (id: string): string[] =>
    chosen.includes(id) ? chosen.filter((current) => current !== id) : [...chosen, id];
  const setForce = (change: Partial<GraphForces>) =>
    onPrefs({ forces: { ...prefs.forces, ...change } });

  const collectionChip = (key: string, ids: string[], active: boolean, body: ReactNode) =>
    onCollections ? (
      <button
        key={key}
        type="button"
        aria-pressed={active}
        onClick={() => onCollections(ids)}
        className={chipClass(active)}
      >
        {body}
      </button>
    ) : (
      <Link
        key={key}
        href={graphHref(worldSlug, { ...params, collectionIds: ids })}
        aria-current={active ? "true" : undefined}
        className={chipClass(active)}
      >
        {body}
      </Link>
    );

  return (
    <div className="flex flex-col gap-2.5 p-1.5 text-sm">
      <Group id="graph-view-label" title={es.graph.view}>
        <Check
          label={es.graph.images}
          checked={prefs.images}
          onChange={(images) => onPrefs({ images })}
        />
        <Check
          label={es.graph.physics}
          checked={prefs.physics && physicsAvailable}
          disabled={!physicsAvailable}
          onChange={(physics) => onPrefs({ physics })}
        />
        {!physicsAvailable && (
          <p className="text-wiki-muted text-xs">{es.graph.physicsUnavailable}</p>
        )}
        {physicsAvailable && prefs.physics && (
          <div className="flex flex-col gap-1">
            {FORCES.map((key) => (
              <label
                key={key}
                className="text-wiki-muted grid min-h-11 grid-cols-[1fr_7.5rem] items-center gap-2 text-[13px] md:min-h-7"
              >
                {es.graph.forces[key]}
                <input
                  type="range"
                  {...FORCE_RANGES[key]}
                  value={prefs.forces[key]}
                  onChange={(event) => setForce({ [key]: Number(event.target.value) })}
                  className="accent-wiki-accent w-full"
                />
              </label>
            ))}
            <Check
              label={es.graph.forces.weights}
              checked={prefs.forces.weights}
              onChange={(weights) => setForce({ weights })}
            />
            <button type="button" onClick={onRearrange} className={buttonClass()}>
              {es.graph.rearrange}
            </button>
          </div>
        )}
      </Group>

      {collections.length > 0 && (
        <Group id="graph-collections-label" title={es.graph.collections}>
          <div className="flex flex-wrap gap-1.5">
            {collectionChip("all", [], chosen.length === 0, es.graph.allCollections)}
            {collections.map((collection) =>
              collectionChip(
                collection.id,
                toggled(collection.id),
                chosen.includes(collection.id),
                <>
                  {collection.name}{" "}
                  <span className="text-wiki-muted font-normal">{collection.count}</span>
                </>,
              ),
            )}
          </div>
        </Group>
      )}

      {params.focus && (
        <Group id="graph-hops-label" title={es.graph.hops}>
          <div className="flex flex-wrap gap-1.5">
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
        </Group>
      )}

      <Group id="graph-kinds-label" title={es.graph.connections}>
        {KINDS.map(({ kind, label }) => (
          <Check
            key={kind}
            label={label}
            checked={enabledKinds.has(kind)}
            onChange={() => onToggleKind(kind)}
          />
        ))}
        <Check
          label={es.graph.thickness}
          checked={prefs.thickness}
          onChange={(thickness) => onPrefs({ thickness })}
        />
        <label className="flex min-h-11 items-center justify-between gap-2 md:min-h-8">
          {es.graph.minWeight}
          <select
            value={minWeight}
            title={es.graph.weightHint}
            onChange={(event) => onMinWeight(Number(event.target.value))}
            className="border-wiki-border bg-wiki-bg rounded-wiki min-h-11 border px-2 md:min-h-7"
          >
            {Array.from({ length: MAX_WEIGHT_FILTER }, (_, index) => (
              <option key={index} value={index + 1}>
                {index + 1}
              </option>
            ))}
          </select>
        </label>
        {!onCollections && (
          <Link
            href={graphHref(worldSlug, { ...params, orphans: !params.orphans })}
            aria-current={params.orphans ? "true" : undefined}
            className={`${chipClass(params.orphans)} self-start`}
          >
            {es.graph.showOrphans}
          </Link>
        )}
      </Group>
    </div>
  );
}

type ActionsProps = {
  mode: GraphMode;
  onModeChange(mode: GraphMode): void;
  /** Herramientas del GM (escritorio, sin «Ver como…»): «Conectar» y «Soltar todos». */
  canEdit?: boolean;
  connectMode?: boolean;
  onToggleConnect?(): void;
  onUnpinAll?(): void;
};

/** Al lado del título: lienzo o lista, y las herramientas del GM. */
export function GraphActionsView({
  mode,
  onModeChange,
  canEdit = false,
  connectMode = false,
  onToggleConnect,
  onUnpinAll,
}: ActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canEdit && (
        <>
          <button
            type="button"
            aria-pressed={connectMode}
            title={es.graph.connectHint}
            onClick={onToggleConnect}
            className={buttonClass(connectMode)}
          >
            {es.graph.connect}
          </button>
          <button type="button" onClick={onUnpinAll} className={buttonClass()}>
            {es.graph.unpinAll}
          </button>
        </>
      )}
      <div
        role="group"
        aria-label={es.graph.modeLabel}
        className="border-wiki-border rounded-wiki flex border p-0.5"
      >
        {(["graph", "list"] as const).map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={mode === one}
            onClick={() => onModeChange(one)}
            className={`rounded-wiki min-h-10 px-3 text-sm md:min-h-7 ${
              mode === one
                ? "bg-wiki-selected text-wiki-text font-semibold"
                : "text-wiki-muted hover:text-wiki-text"
            }`}
          >
            {one === "graph" ? es.graph.modeGraph : es.graph.modeList}
          </button>
        ))}
      </div>
    </div>
  );
}
