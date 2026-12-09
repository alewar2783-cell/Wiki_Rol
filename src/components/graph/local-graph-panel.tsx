"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { es } from "@/i18n/es";
import { graphHref } from "@/lib/graph/params";
import {
  GRAPH_MAX_HOPS,
  type GraphData,
  type GraphEdgeKind,
  type GraphNode,
} from "@/lib/graph/types";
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
// Mientras no hay datos el hook de las tarjetas recibe siempre la misma lista (identidad estable)
const NO_NODES: GraphNode[] = [];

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

// La parte visual del panel «Conexiones»: sin estado propio, así se prueba con `renderToStaticMarkup`.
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
  // Las pantallas anteriores siguen ocultas en el DOM (Activity): los ids no pueden repetirse
  const uid = useId();
  const titleId = `${uid}-title`;
  const bodyId = `${uid}-body`;
  const hopsLabelId = `${uid}-hops`;
  return (
    <section
      aria-labelledby={titleId}
      className="border-wiki-border flex flex-col gap-3 border-t pt-4"
    >
      <h2 id={titleId} className="text-lg font-bold">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          title={es.graph.panelToggle}
          className="hover:text-wiki-accent flex items-center gap-1"
        >
          <Chevron size={18} aria-hidden />
          {es.graph.panelTitle}
        </button>
      </h2>

      {open && (
        <div id={bodyId} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span id={hopsLabelId} className="text-wiki-muted text-xs font-bold">
              {es.graph.panelHops}
            </span>
            <div role="group" aria-labelledby={hopsLabelId} className="flex gap-2">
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

type Props = {
  pageId: string;
  worldSlug: string;
  /** Estado inicial: saltos (1 por defecto) y si arranca desplegado (por defecto, plegado en todas las pantallas). */
  initial?: { hops?: Hops; open?: boolean };
};

type Loaded = { key: string; data: GraphData | null };

// El panel «Conexiones» de cada página (F10a): el grafo local alrededor de la página. Arranca plegado: los datos
// se piden con una server action y Cytoscape se carga solo cuando la persona lo despliega. Se vuelven a pedir
// al desplegar, al cambiar los saltos y al volver el foco a la pestaña; un error se reintenta de la misma forma.
export function LocalGraphPanel({ pageId, worldSlug, initial }: Props) {
  const [open, setOpen] = useState(initial?.open ?? false);
  const [hops, setHops] = useState<Hops>(initial?.hops ?? 1);
  const [result, setResult] = useState<Loaded | null>(null);
  // Cada cambio de `refresh` vuelve a pedir el grafo (al recuperar el foco)
  const [refresh, setRefresh] = useState(0);
  const key = `${pageId}:${hops}`;

  // Mientras no llegue la respuesta de estos saltos, se muestra «cargando»
  const current = result?.key === key ? result.data : undefined;
  const status = localGraphStatus(current);
  const preview = useGraphPreview(worldSlug, current?.nodes ?? NO_NODES);
  const { clearCache } = preview;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    loadLocalGraph(worldSlug, pageId, hops)
      .catch(() => null)
      .then((data) => {
        if (cancelled) return;
        setResult((previous) => {
          if (previous?.key === key && previous.data) {
            // Si falla el refresco o no cambió nada se conserva lo que ya se dibuja (sin reacomodar)
            if (!data || JSON.stringify(previous.data) === JSON.stringify(data)) return previous;
          }
          return { key, data };
        });
      });
    return () => {
      cancelled = true;
    };
  }, [open, key, worldSlug, pageId, hops, refresh]);

  // Sin canal en vivo: con el panel desplegado, al volver el foco se pide de nuevo
  useEffect(() => {
    if (!open) return;
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      clearCache();
      setRefresh((count) => count + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [open, clearCache]);

  const toggle = () => {
    // Al plegar se olvida lo cargado: al desplegar otra vez se pide de nuevo
    if (open) setResult(null);
    setOpen(!open);
  };

  return (
    <>
      <LocalGraphPanelView
        worldSlug={worldSlug}
        pageId={pageId}
        open={open}
        onToggle={toggle}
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
            ignorePositions
          />
        )}
      </LocalGraphPanelView>
      {preview.layer}
    </>
  );
}
