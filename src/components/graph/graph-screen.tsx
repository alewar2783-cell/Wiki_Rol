"use client";

import dynamic from "next/dynamic";
import { useRouter } from "@/components/panels/panel-context";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { es } from "@/i18n/es";
import type { AudienceGroups } from "@/lib/visibility";
import { pinGraphNodes, unpinGraphNodes } from "@/server/actions/graph-edit";
import type { GraphParams } from "@/lib/graph/params";
import type { GraphData, GraphEdgeKind } from "@/lib/graph/types";
import { GraphListView } from "./graph-list-view";
import { GraphNoticeView } from "./graph-notice-view";
import { useGraphPreview } from "./graph-preview";
import { GraphToolbarView } from "./graph-toolbar-view";
import { ManualLinkPanel, type ManualLinkMode } from "./manual-link-panel";

// Cytoscape toca el DOM: el lienzo se carga solo en el navegador.
const GraphCanvas = dynamic(() => import("./graph-canvas").then((module) => module.GraphCanvas), {
  ssr: false,
  loading: () => <div aria-busy="true" className="bg-wiki-canvas h-full w-full animate-pulse" />,
});

type Mode = "graph" | "list";

const ALL_KINDS: GraphEdgeKind[] = ["mention", "relation", "manual"];

type Props = {
  data: GraphData;
  params: GraphParams;
  worldSlug: string;
  /** El GM sin «Ver como…» (lo decide el servidor); el cliente además exige puntero fino. */
  canEdit?: boolean;
  groups?: AudienceGroups | null;
};

// ¿El dispositivo tiene un puntero preciso (ratón)? Editar el grafo arrastrando solo se ofrece en escritorio.
const subscribeFinePointer = (onChange: () => void) => {
  const query = window.matchMedia("(pointer: fine)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const readFinePointer = () => window.matchMedia("(pointer: fine)").matches;

// La pantalla «Grafo» (F10a): barra de filtros, el lienzo (o la lista accesible) y los avisos. El servidor ya
// filtró todo según quién mira; acá solo se guarda lo que es del navegador (qué tipos de arista se dibujan y
// grafo/lista). El lienzo se recrea cuando cambia la identidad de `data` o `enabledKinds`, por eso ambos se
// mantienen estables entre renders.
export function GraphScreen({
  data: incoming,
  params,
  worldSlug,
  canEdit: serverCanEdit = false,
  groups = null,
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

  const preview = useGraphPreview(worldSlug, data.nodes);
  const { clearCache } = preview;

  // Sin canal en vivo: el grafo se vuelve a pedir cuando la pestaña recupera el foco
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      clearCache();
      router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router, clearCache]);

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

  return (
    <div className="flex flex-col gap-4">
      <GraphToolbarView
        worldSlug={worldSlug}
        params={params}
        collections={data.collections}
        enabledKinds={enabledKinds}
        mode={mode}
        onToggleKind={toggleKind}
        onModeChange={setMode}
        canEdit={canEdit}
        connectMode={connectMode}
        onToggleConnect={() => setConnectMode((current) => !current)}
        onUnpinAll={onUnpinAll}
      />

      {editError && (
        <p role="alert" className="text-wiki-danger text-sm">
          {editError}
        </p>
      )}

      {notice && (
        <GraphNoticeView
          kind={notice}
          worldSlug={worldSlug}
          totalNodes={data.totalNodes}
          collections={data.collections}
        />
      )}
      {!notice && data.trimmed && <GraphNoticeView kind="trimmed" worldSlug={worldSlug} />}

      {!notice &&
        (mode === "list" ? (
          <GraphListView data={data} worldSlug={worldSlug} />
        ) : (
          <div className="flex flex-col gap-4 pane-lg:flex-row">
            <div
              role="region"
              aria-label={es.graph.screenLabel}
              className="border-wiki-border bg-wiki-canvas rounded-wiki relative isolate h-[calc(100dvh-20rem)] min-h-[24rem] min-w-0 flex-1 overflow-hidden border"
            >
              <GraphCanvas
                data={data}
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
              />
            </div>
            {canEdit && panel && groups && (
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
        ))}

      {preview.layer}
    </div>
  );
}
