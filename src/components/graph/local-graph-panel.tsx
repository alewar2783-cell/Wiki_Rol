"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { es } from "@/i18n/es";
import { graphHref } from "@/lib/graph/params";
import { GRAPH_MAX_HOPS, type GraphData, type GraphEdgeKind } from "@/lib/graph/types";
import { loadLocalGraph } from "@/server/actions/graph";
import { useGraphPreview } from "./graph-preview";

// Cytoscape toca el DOM: el lienzo se carga solo en el navegador, y recién cuando se despliega el panel.
const GraphCanvas = dynamic(() => import("./graph-canvas").then((module) => module.GraphCanvas), {
  ssr: false,
  loading: () => <div aria-busy="true" className="bg-wiki-canvas h-full w-full animate-pulse" />,
});

type Hops = 1 | 2 | 3;
export type LocalGraphStatus = "loading" | "error" | "empty" | "ready";

const HOPS_OPTIONS = Array.from({ length: GRAPH_MAX_HOPS }, (_, index) => (index + 1) as Hops);
// En el panel se dibujan siempre los dos tipos de conexión; los interruptores están en la pantalla del grafo.
const ALL_KINDS: ReadonlySet<GraphEdgeKind> = new Set<GraphEdgeKind>(["mention", "relation"]);
// Desde este ancho el panel arranca desplegado; por debajo (celular) queda plegado
const DESKTOP_QUERY = "(min-width: 768px)";

/** Qué mostrar según lo que llegó: sin respuesta = error; sin ninguna arista (solo la página) = vacío. */
export function localGraphStatus(data: GraphData | null | undefined): LocalGraphStatus {
  if (data === undefined) return "loading";
  if (data === null) return "error";
  return data.edges.length === 0 ? "empty" : "ready";
}

type ViewProps = {
  worldSlug: string;
  pageId: string;
  open: boolean;
  onToggle(): void;
  hops: Hops;
  onHopsChange(hops: Hops): void;
  status: LocalGraphStatus;
  /** El grafo se recortó para respetar el tope. */
  trimmed?: boolean;
  /** El lienzo (solo se dibuja cuando `status` es `ready`). */
  children?: ReactNode;
};

// La parte visual del panel «Conexiones»: sin hooks, así se prueba con `renderToStaticMarkup`.
export function LocalGraphPanelView({
  worldSlug,
  pageId,
  open,
  onToggle,
  hops,
  onHopsChange,
  status,
  trimmed = false,
  children,
}: ViewProps) {
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <section
      aria-labelledby="local-graph-title"
      className="border-wiki-border flex flex-col gap-3 border-t pt-4"
    >
      <h2 id="local-graph-title" className="text-lg font-bold">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls="local-graph-body"
          title={es.graph.panelToggle}
          className="hover:text-wiki-accent flex items-center gap-1"
        >
          <Chevron size={18} aria-hidden />
          {es.graph.panelTitle}
        </button>
      </h2>

      {open && (
        <div id="local-graph-body" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span id="local-graph-hops-label" className="text-wiki-muted text-xs font-bold">
              {es.graph.panelHops}
            </span>
            <div role="group" aria-labelledby="local-graph-hops-label" className="flex gap-2">
              {HOPS_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => onHopsChange(option)}
                  aria-pressed={hops === option}
                  className={`rounded-wiki border px-2 py-1 text-sm hover:underline ${
                    hops === option
                      ? "border-wiki-accent bg-wiki-panel text-wiki-accent font-bold"
                      : "border-wiki-border text-wiki-link"
                  }`}
                >
                  {es.graph.hopsOption(option)}
                </button>
              ))}
            </div>
            {status === "ready" && (
              <Link
                href={graphHref(worldSlug, { focus: pageId, hops })}
                className="text-wiki-link ml-auto text-sm hover:underline"
              >
                {es.graph.seeInGraph} →
              </Link>
            )}
          </div>

          {status === "loading" && (
            <p role="status" className="text-wiki-muted text-sm">
              {es.graph.panelLoading}
            </p>
          )}
          {status === "error" && (
            <p role="alert" className="text-wiki-muted text-sm">
              {es.graph.panelError}
            </p>
          )}
          {status === "empty" && (
            <p role="status" className="text-wiki-muted text-sm">
              {es.graph.panelEmpty}
            </p>
          )}
          {status === "ready" && trimmed && (
            <p role="status" className="text-wiki-muted text-sm">
              {es.graph.trimmedNotice}
            </p>
          )}
          {status === "ready" && (
            <div
              role="region"
              aria-label={es.graph.screenLabel}
              className="border-wiki-border bg-wiki-canvas rounded-wiki relative isolate h-80 overflow-hidden border"
            >
              {children}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

const subscribeDesktop = (notify: () => void) => {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};
const isDesktop = () => window.matchMedia(DESKTOP_QUERY).matches;
// En el servidor (y al hidratar) se arranca plegado: el celular no paga el costo
const isDesktopOnServer = () => false;

type Props = {
  pageId: string;
  worldSlug: string;
  /** Estado inicial: saltos (1 por defecto) y si arranca desplegado (por defecto, según el ancho de la pantalla). */
  initial?: { hops?: Hops; open?: boolean };
};

// El panel «Conexiones» de cada página (F10a): el grafo local alrededor de la página. Los datos se piden con
// una server action solo cuando el panel está desplegado, y Cytoscape se carga recién entonces.
export function LocalGraphPanel({ pageId, worldSlug, initial }: Props) {
  const desktop = useSyncExternalStore(subscribeDesktop, isDesktop, isDesktopOnServer);
  const [userOpen, setUserOpen] = useState<boolean | null>(initial?.open ?? null);
  const open = userOpen ?? desktop;
  const [hops, setHops] = useState<Hops>(initial?.hops ?? 1);
  const [result, setResult] = useState<{ key: string; data: GraphData | null } | null>(null);
  const loadedKey = useRef<string | null>(null);
  const key = `${pageId}:${hops}`;

  useEffect(() => {
    if (!open || loadedKey.current === key) return;
    let cancelled = false;
    loadLocalGraph(worldSlug, pageId, hops)
      .catch(() => null)
      .then((data) => {
        if (cancelled) return;
        loadedKey.current = key;
        setResult({ key, data });
      });
    return () => {
      cancelled = true;
    };
  }, [open, key, worldSlug, pageId, hops]);

  // Mientras no llegue la respuesta de estos saltos, se muestra «cargando»
  const current = result?.key === key ? result.data : undefined;
  const status = localGraphStatus(current);
  const preview = useGraphPreview(worldSlug, current?.nodes ?? []);

  return (
    <>
      <LocalGraphPanelView
        worldSlug={worldSlug}
        pageId={pageId}
        open={open}
        onToggle={() => setUserOpen(!open)}
        hops={hops}
        onHopsChange={setHops}
        status={status}
        trimmed={current?.trimmed ?? false}
      >
        {current && status === "ready" && (
          <GraphCanvas
            data={current}
            enabledKinds={ALL_KINDS}
            worldSlug={worldSlug}
            focusId={pageId}
            onHover={preview.onHover}
            onSelect={preview.onSelect}
          />
        )}
      </LocalGraphPanelView>
      {preview.layer}
    </>
  );
}
