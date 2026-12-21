"use client";

import dynamic from "next/dynamic";
import { useRouter } from "@/components/panels/panel-context";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { es } from "@/i18n/es";
import type { AudienceGroups } from "@/lib/visibility";
import { pinGraphNodes, unpinGraphNodes } from "@/server/actions/graph-edit";
import { graphHref, type GraphParams } from "@/lib/graph/params";
import Link from "next/link";
import type { GraphData, GraphEdgeKind } from "@/lib/graph/types";
import { GraphListView } from "./graph-list-view";
import { GraphNoticeView } from "./graph-notice-view";
import { useGraphPreview } from "./graph-preview";
import {
  activeFilters,
  GraphActionsView,
  GraphFiltersView,
  type GraphMode as Mode,
} from "./graph-filters-view";
import { useGraphPrefs } from "./use-graph-prefs";
import { PHYSICS_MAX_NODES } from "@/lib/graph/forces";
import { filterGraph } from "@/lib/graph/weights";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { SlidersHorizontalIcon } from "@/components/icons/sliders-horizontal";
import { Menu } from "@/components/shell/ui";
import { ManualLinkPanel, type ManualLinkMode } from "./manual-link-panel";

// Cytoscape toca el DOM: el lienzo se carga solo en el navegador.
const GraphCanvas = dynamic(() => import("./graph-canvas").then((module) => module.GraphCanvas), {
  ssr: false,
  loading: () => <div aria-busy="true" className="bg-wiki-canvas h-full w-full animate-pulse" />,
});

const ALL_KINDS: GraphEdgeKind[] = ["mention", "relation", "manual"];

type Props = {
  data: GraphData;
  params: GraphParams;
  worldSlug: string;
  /** El GM sin «Ver como…» (lo decide el servidor); el cliente además exige puntero fino. */
  canEdit?: boolean;
  groups?: AudienceGroups | null;
  /** La imagen de cada página, por id. */
  images?: Record<string, string>;
  title: ReactNode;
  /** Al pie del inicio del mundo: más bajo, y las colecciones se filtran sin salir de ahí. */
  embedded?: boolean;
};

/** Las imágenes llegan con un enlace nuevo en cada visita: solo cuenta si cambió de qué páginas son. */
const sameKeys = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys(a).sort().join() === Object.keys(b).sort().join();
const NO_IMAGES: Record<string, string> = {};

// ¿El dispositivo tiene un puntero preciso (ratón)? Editar el grafo arrastrando solo se ofrece en escritorio.
const subscribeFinePointer = (onChange: () => void) => {
  const query = window.matchMedia("(pointer: fine)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const readFinePointer = () => window.matchMedia("(pointer: fine)").matches;

// La pantalla «Grafo» (F10a): el menú de filtros, el lienzo (o la lista accesible) y los avisos. El servidor ya
// filtró todo según quién mira; acá solo se guarda lo que es del navegador (qué tipos de arista se dibujan y
// grafo/lista). El lienzo se recrea cuando cambia la identidad de `data` o `enabledKinds`, por eso ambos se
// mantienen estables entre renders.
export function GraphScreen({
  data: incoming,
  params: urlParams,
  worldSlug,
  canEdit: serverCanEdit = false,
  groups = null,
  images: incomingImages = NO_IMAGES,
  title,
  embedded = false,
}: Props) {
  const router = useRouter();
  const finePointer = useSyncExternalStore(subscribeFinePointer, readFinePointer, () => false);
  const canEdit = serverCanEdit && finePointer && groups !== null;
  const [connectMode, setConnectMode] = useState(false);
  const [panel, setPanel] = useState<ManualLinkMode | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [enabledKinds, setEnabledKinds] = useState<ReadonlySet<GraphEdgeKind>>(
    () => new Set(ALL_KINDS),
  );
  const [mode, setMode] = useState<Mode>("graph");

  // Al volver el foco la página se refresca y llega un objeto `data` nuevo aunque no haya cambiado nada:
  // se conserva el anterior (misma identidad) para no reacomodar el grafo sin necesidad. Se compara solo
  // cuando `incoming` cambia de identidad (no en cada render, p. ej. al pasar el cursor por un nodo).
  const [data, setData] = useState(incoming);
  const [seen, setSeen] = useState(incoming);
  if (seen !== incoming) {
    setSeen(incoming);
    if (JSON.stringify(data) !== JSON.stringify(incoming)) setData(incoming);
  }

  const [images, setImages] = useState(incomingImages);
  if (images !== incomingImages && !sameKeys(images, incomingImages)) setImages(incomingImages);

  const { prefs, save } = useGraphPrefs();
  const [minWeight, setMinWeight] = useState(1);
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  const [arrangement, setArrangement] = useState(0);
  const params = embedded ? { ...urlParams, collectionIds } : urlParams;
  const shown = useMemo(
    () => filterGraph(data, { collectionIds, minWeight }),
    [data, collectionIds, minWeight],
  );
  const physicsAvailable = shown.nodes.length <= PHYSICS_MAX_NODES;
  const filters = activeFilters(params, enabledKinds, minWeight);

  const preview = useGraphPreview(worldSlug, data.nodes);
  const { clearCache } = preview;

  // Sin canal en vivo: el grafo se vuelve a pedir cuando la pestaña recupera el foco
  useEffect(() => {
    if (embedded) return;
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      clearCache();
      router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router, clearCache, embedded]);

  const toggleKind = (kind: GraphEdgeKind) =>
    setEnabledKinds((current) => {
      const next = new Set(current);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });

  // Guarda lo que hizo el GM en el lienzo y vuelve a pedir el grafo
  const runEdit = useCallback(
    async (action: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
      setEditError(null);
      let ok = false;
      try {
        const result = await action();
        ok = result.ok;
        if (!result.ok) setEditError(result.error);
      } catch {
        setEditError(es.graph.errors.generic);
      }
      router.refresh();
      return ok;
    },
    [router],
  );
  const onPin = useCallback(
    (nodes: { id: string; x: number; y: number }[]) =>
      runEdit(() => pinGraphNodes(worldSlug, nodes)),
    [runEdit, worldSlug],
  );
  const onUnpin = (pageId: string) => void runEdit(() => unpinGraphNodes(worldSlug, [pageId]));
  const onUnpinAll = () => {
    if (window.confirm(es.graph.unpinAllConfirm))
      void runEdit(() => unpinGraphNodes(worldSlug, null));
  };
  const titleOf = (id: string) => data.nodes.find((node) => node.id === id)?.title ?? "";
  const onConnect = (sourceId: string, targetId: string) =>
    setPanel({
      kind: "new",
      source: { id: sourceId, title: titleOf(sourceId) },
      target: { id: targetId, title: titleOf(targetId) },
    });
  const onEdgeTap = (edgeId: string) => {
    const edge = data.edges.find((candidate) => candidate.id === edgeId);
    if (!edge?.manage) return;
    setPanel({
      kind: "edit",
      edge,
      sourceTitle: titleOf(edge.source),
      targetTitle: titleOf(edge.target),
    });
  };

  // Un grafo local sin ningún nodo se muestra igual que una página que no existe (no se revela el motivo)
  const notice =
    params.focus && data.nodes.length === 0 && !data.truncated
      ? ("notFound" as const)
      : data.truncated
        ? ("truncated" as const)
        : data.nodes.length === 0
          ? ("empty" as const)
          : null;

  const drawn = !notice && mode === "graph";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {title}
        <GraphActionsView
          mode={mode}
          onModeChange={setMode}
          canEdit={canEdit}
          connectMode={connectMode}
          onToggleConnect={() => setConnectMode((current) => !current)}
          onUnpinAll={onUnpinAll}
        />
      </div>

      {editError && (
        <p role="alert" className="text-wiki-danger text-sm">
          {editError}
        </p>
      )}
      {!notice && data.trimmed && <GraphNoticeView kind="trimmed" worldSlug={worldSlug} />}

      <div className="flex flex-col gap-4 pane-lg:flex-row">
        <div className={`relative min-w-0 flex-1 ${drawn ? "" : "pt-12"}`}>
          {/* Siempre en el mismo lugar del árbol: elegir un filtro no lo cierra, aunque cambie lo de abajo */}
          <div className="absolute top-2 right-2 z-20">
            <Menu
              label={es.graph.toolbarLabel}
              align="right"
              keepOpen
              width="w-80"
              triggerClass="wiki-float flex min-h-11 items-center gap-1.5 px-2.5 text-sm md:min-h-8"
              trigger={
                <>
                  <SlidersHorizontalIcon size={16} />
                  {es.graph.filters}
                  {filters > 0 && (
                    <span className="bg-wiki-selected rounded-full px-1.5 text-xs font-semibold tabular-nums">
                      {filters}
                    </span>
                  )}
                  <CaretDownIcon size={12} />
                </>
              }
            >
              <GraphFiltersView
                worldSlug={worldSlug}
                params={params}
                collections={data.collections}
                enabledKinds={enabledKinds}
                onToggleKind={toggleKind}
                prefs={prefs}
                onPrefs={save}
                minWeight={minWeight}
                onMinWeight={setMinWeight}
                physicsAvailable={physicsAvailable}
                onRearrange={() => setArrangement((current) => current + 1)}
                onCollections={embedded ? setCollectionIds : undefined}
              />
            </Menu>
          </div>

          {notice ? (
            <GraphNoticeView
              kind={notice}
              worldSlug={worldSlug}
              totalNodes={data.totalNodes}
              collections={data.collections}
            />
          ) : mode === "list" ? (
            <GraphListView data={shown} worldSlug={worldSlug} />
          ) : (
            <div
              role="region"
              aria-label={es.graph.screenLabel}
              className={`border-wiki-border bg-wiki-canvas rounded-wiki relative isolate min-h-[24rem] overflow-hidden border ${
                embedded ? "h-[28rem]" : "h-[calc(100dvh-15rem)]"
              }`}
            >
              <GraphCanvas
                data={shown}
                enabledKinds={enabledKinds}
                worldSlug={worldSlug}
                focusId={params.focus}
                onHover={preview.onHover}
                onSelect={preview.onSelect}
                canEdit={canEdit}
                connectMode={canEdit && connectMode}
                onPin={onPin}
                onConnect={onConnect}
                onEdgeTap={onEdgeTap}
                onUnpin={onUnpin}
                images={prefs.images ? images : undefined}
                thickness={prefs.thickness}
                forces={prefs.physics && physicsAvailable ? prefs.forces : null}
                arrangement={arrangement}
                zoomButtons
                embedded={embedded}
              />
              {/* En el celular el dedo desplaza la pantalla: un toque abre el grafo entero */}
              {embedded && (
                <Link
                  href={graphHref(worldSlug, {})}
                  aria-label={es.graph.openFull}
                  className="absolute inset-0 z-10 hidden pointer-coarse:block"
                />
              )}
            </div>
          )}
        </div>
        {canEdit && panel && groups && drawn && (
          <div className="w-full shrink-0 pane-lg:w-80">
            <ManualLinkPanel
              worldSlug={worldSlug}
              mode={panel}
              groups={groups}
              onClose={() => setPanel(null)}
              onSaved={() => {
                setPanel(null);
                router.refresh();
              }}
            />
          </div>
        )}
      </div>
      {!notice && (
        <p className="text-wiki-muted text-xs">
          {es.graph.summary(shown.nodes.length, shown.edges.length)}. {es.graph.legend}
        </p>
      )}

      {preview.layer}
    </div>
  );
}
