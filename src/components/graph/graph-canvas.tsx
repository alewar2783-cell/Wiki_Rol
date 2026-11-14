"use client";

import type cytoscape from "cytoscape";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { collectionColors, edgeStyle } from "@/lib/graph/style";
import { toElements } from "@/lib/graph/elements";
import type { GraphData, GraphEdgeKind } from "@/lib/graph/types";

// El lienzo del grafo de conexiones (F10a): Cytoscape.js directo, sin wrapper, con el layout `fcose`.
// Cytoscape solo se carga en el cliente (import dinámico dentro de un efecto). No se prueba con Vitest
// (no hay DOM): lo cubre Playwright, que se apoya en los atributos `data-graph-*` del contenedor.

type Props = {
  data: GraphData;
  /** Qué tipos de arista se dibujan. */
  enabledKinds: ReadonlySet<GraphEdgeKind>;
  worldSlug: string;
  /** El nodo que se resalta (el centro del grafo local). */
  focusId?: string | null;
  /** Ratón sobre un nodo (o `null` al salir). `x`/`y`: el centro del nodo en coordenadas de la ventana. */
  onHover(node: { id: string; x: number; y: number } | null): void;
  /** Clic de ratón o toque sobre un nodo. `touch` indica si el dispositivo es táctil. */
  onSelect(node: { id: string; x: number; y: number; touch: boolean }): void;
};

/** Los colores del tema que usa el lienzo (variables CSS `--wiki-*`). */
type GraphTheme = { bg: string; accent: string; text: string; muted: string; border: string };

const FALLBACK_THEME: GraphTheme = {
  bg: "#14161c",
  accent: "#d4a24c",
  text: "#e8e6e3",
  muted: "#9a9a9a",
  border: "#3a3d46",
};

// Por encima de este número de nodos el layout no se anima y usa la calidad «draft».
const BIG_GRAPH = 300;
// Con pocos nodos se publican sus posiciones en pantalla (las usa Playwright).
const POSITIONS_MAX_NODES = 200;
// Opacidad de las aristas atenuadas (las menciones).
const MUTED_EDGE_OPACITY = 0.45;

function readTheme(): GraphTheme {
  const style = getComputedStyle(document.documentElement);
  const read = (cssVar: string, fallback: string) =>
    style.getPropertyValue(cssVar).trim() || fallback;
  return {
    bg: read("--wiki-bg", FALLBACK_THEME.bg),
    accent: read("--wiki-accent", FALLBACK_THEME.accent),
    text: read("--wiki-text", FALLBACK_THEME.text),
    muted: read("--wiki-text-muted", FALLBACK_THEME.muted),
    border: read("--wiki-panel-border", FALLBACK_THEME.border),
  };
}

function buildStyle(theme: GraphTheme): cytoscape.StylesheetJson {
  const mention = edgeStyle("mention");
  const relation = edgeStyle("relation");
  const opacity = (key: "muted" | "normal") => (key === "muted" ? MUTED_EDGE_OPACITY : 1);
  return [
    {
      selector: "node",
      style: {
        "background-color": "data(color)",
        width: "data(size)",
        height: "data(size)",
        "border-width": 1,
        "border-color": theme.border,
        label: "data(label)",
        color: theme.text,
        "font-size": 10,
        "text-valign": "bottom",
        "text-halign": "center",
        "text-margin-y": 4,
        "text-wrap": "ellipsis",
        "text-max-width": "110px",
        "text-background-color": theme.bg,
        "text-background-opacity": 0.7,
        "text-background-padding": "1px",
        // Con mucho alejamiento las etiquetas solo estorban
        "min-zoomed-font-size": 7,
      },
    },
    // Si la imagen del ícono no carga, queda el círculo de color
    {
      selector: "node[icon]",
      style: {
        "background-image": "data(icon)",
        "background-width": "70%",
        "background-height": "70%",
        "background-fit": "none",
        "background-clip": "node",
      },
    },
    { selector: 'node[kind = "folder"]', style: { shape: "round-rectangle" } },
    {
      selector: "node.focus",
      style: { "border-width": 4, "border-color": theme.accent },
    },
    {
      selector: "edge",
      style: {
        width: "data(width)",
        "line-color": theme.muted,
        opacity: opacity(mention.opacityKey),
        "curve-style": "straight",
      },
    },
    {
      selector: 'edge[kind = "relation"]',
      style: {
        "line-color": theme.accent,
        opacity: opacity(relation.opacityKey),
        "curve-style": "bezier",
        "target-arrow-shape": relation.arrow ? "triangle" : "none",
        "target-arrow-color": theme.accent,
        label: "data(label)",
        color: theme.muted,
        "font-size": 9,
        "text-rotation": "autorotate",
        "text-background-color": theme.bg,
        "text-background-opacity": 0.8,
        "min-zoomed-font-size": 8,
      },
    },
  ];
}

// `fcose` se registra una sola vez en la vida de la página.
let fcoseRegistered = false;

const isTouchDevice = () => window.matchMedia("(pointer: coarse)").matches;

function GraphCanvasView({ data, enabledKinds, worldSlug, focusId, onHover, onSelect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [cy, setCy] = useState<cytoscape.Core | null>(null);
  const themeRef = useRef<GraphTheme | null>(null);

  // Lo último que llegó por props, para los manejadores que se enlazan una sola vez
  const latest = useRef({ data, enabledKinds, worldSlug, onHover, onSelect });
  useEffect(() => {
    latest.current = { data, enabledKinds, worldSlug, onHover, onSelect };
  });

  // La instancia de Cytoscape: se crea al montar y se destruye al desmontar.
  useEffect(() => {
    let cancelled = false;
    let instance: cytoscape.Core | null = null;
    void (async () => {
      let modules;
      try {
        modules = await Promise.all([import("cytoscape"), import("cytoscape-fcose")]);
      } catch {
        // Sin las librerías no hay lienzo: queda marcado para quien lo observe
        if (!cancelled && containerRef.current) containerRef.current.dataset.graphReady = "error";
        return;
      }
      const [{ default: cytoscapeLib }, { default: fcose }] = modules;
      if (cancelled || !containerRef.current) return;
      if (!fcoseRegistered) {
        cytoscapeLib.use(fcose);
        fcoseRegistered = true;
      }
      instance = cytoscapeLib({
        container: containerRef.current,
        elements: [],
        minZoom: 0.1,
        maxZoom: 3,
      });
      setCy(instance);
    })();
    return () => {
      cancelled = true;
      instance?.destroy();
    };
  }, []);

  // Los colores del tema: se leen al montar y cuando cambia el atributo `style` o `class` de <html>.
  useEffect(() => {
    if (!cy || cy.destroyed()) return;
    const apply = () => {
      const theme = readTheme();
      themeRef.current = theme;
      cy.style(buildStyle(theme));
      // Los colores de las colecciones dependen del fondo: se recalculan sin tocar el layout
      const { data: current, enabledKinds: kinds, worldSlug: slug } = latest.current;
      const colors = collectionColors(current.collections, theme);
      const { nodes } = toElements(current, {
        enabledKinds: kinds,
        worldSlug: slug,
        colors,
        fallbackColor: theme.muted,
      });
      cy.batch(() => {
        for (const node of nodes) {
          const id = node.data.id;
          if (id) cy.getElementById(id).data("color", node.data.color);
        }
      });
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style", "class"],
    });
    return () => observer.disconnect();
  }, [cy]);

  // Los elementos y el layout: se recrean cuando cambian los datos o los tipos de arista.
  useEffect(() => {
    const container = containerRef.current;
    if (!cy || cy.destroyed() || !container) return;
    const theme = themeRef.current ?? readTheme();
    const colors = collectionColors(data.collections, theme);
    const { nodes, edges } = toElements(data, {
      enabledKinds,
      worldSlug,
      colors,
      fallbackColor: theme.muted,
    });

    const publishPositions = () => {
      if (cy.destroyed()) return;
      if (cy.nodes().length > POSITIONS_MAX_NODES) {
        delete container.dataset.nodePositions;
        return;
      }
      // Píxeles dentro del contenedor (esquina superior izquierda = 0, 0)
      const positions: Record<string, [number, number]> = {};
      cy.nodes().forEach((node) => {
        const point = node.renderedPosition();
        positions[node.id()] = [Math.round(point.x), Math.round(point.y)];
      });
      container.dataset.nodePositions = JSON.stringify(positions);
    };
    let frame = 0;
    const schedulePositions = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        publishPositions();
      });
    };

    container.dataset.graphReady = "false";
    container.dataset.graphNodes = String(nodes.length);
    container.dataset.graphEdges = String(edges.length);

    cy.batch(() => {
      cy.elements().remove();
      cy.add([
        ...nodes.map((node) => ({ ...node, group: "nodes" as const })),
        ...edges.map((edge) => ({ ...edge, group: "edges" as const })),
      ]);
      if (focusId) cy.getElementById(focusId).addClass("focus");
    });

    cy.on("pan zoom position", schedulePositions);

    if (nodes.length === 0) {
      container.dataset.graphReady = "true";
      publishPositions();
      return () => {
        cy.off("pan zoom position", schedulePositions);
        if (frame) cancelAnimationFrame(frame);
      };
    }

    const big = nodes.length > BIG_GRAPH;
    // Las opciones propias de `fcose` no están en los tipos de Cytoscape.
    // Sin animación: con `animate: true` el `layoutstop` solo llega cuando terminan las animaciones de los nodos, y si el
    // efecto se repite antes de que acaben (p. ej. al alternar un tipo de arista dos veces seguidas) los nodos nuevos,
    // con los mismos ids, nunca se animan y el layout no termina jamás (`data-graph-ready` se quedaba en «false»).
    // Sin animación el `layoutstop` sale dentro de `layout.run()`.
    const layout = cy.layout({
      name: "fcose",
      quality: big ? "draft" : "default",
      animate: false,
      randomize: true,
      fit: true,
      padding: 30,
      nodeDimensionsIncludeLabels: false,
    } as cytoscape.LayoutOptions);
    let stopped = false;
    layout.one("layoutstop", () => {
      if (stopped || cy.destroyed()) return;
      container.dataset.graphReady = "true";
      publishPositions();
    });
    layout.run();

    return () => {
      stopped = true;
      layout.stop();
      cy.off("pan zoom position", schedulePositions);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [cy, data, enabledKinds, worldSlug, focusId]);

  // Los eventos del ratón y del toque sobre los nodos.
  useEffect(() => {
    const container = containerRef.current;
    if (!cy || cy.destroyed() || !container) return;
    const clientPoint = (node: cytoscape.NodeSingular) => {
      const rect = container.getBoundingClientRect();
      const point = node.renderedPosition();
      return { id: node.id(), x: rect.left + point.x, y: rect.top + point.y };
    };
    const onOver = (event: cytoscape.EventObject) => {
      container.style.cursor = "pointer";
      if (isTouchDevice()) return;
      latest.current.onHover(clientPoint(event.target as cytoscape.NodeSingular));
    };
    const onOut = () => {
      container.style.cursor = "";
      if (isTouchDevice()) return;
      latest.current.onHover(null);
    };
    const onTap = (event: cytoscape.EventObject) => {
      latest.current.onSelect({
        ...clientPoint(event.target as cytoscape.NodeSingular),
        touch: isTouchDevice(),
      });
    };
    // Al arrastrar o mover la vista la tarjeta de hover quedaría descolocada
    const onMove = () => latest.current.onHover(null);
    cy.on("mouseover", "node", onOver);
    cy.on("mouseout", "node", onOut);
    cy.on("tap", "node", onTap);
    cy.on("grab viewport", onMove);
    return () => {
      container.style.cursor = "";
      cy.off("mouseover", "node", onOver);
      cy.off("mouseout", "node", onOut);
      cy.off("tap", "node", onTap);
      cy.off("grab viewport", onMove);
    };
  }, [cy]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={es.graph.canvasLabel(data.nodes.length)}
      className="h-full min-h-[24rem] w-full"
    />
  );
}

/**
 * Con `cacheComponents` Next deja las pantallas anteriores ocultas (React `Activity`) y las vuelve a mostrar al volver
 * atrás. Al ocultarse, los efectos con limpieza destruyen la instancia de Cytoscape y al mostrarse no se vuelve a
 * crear. Los efectos de layout se limpian al ocultarse: ahí se cambia la `key` y el lienzo nace limpio, ya a la vista
 * (mismo patrón que `MapCanvas`).
 */
export function GraphCanvas(props: Props) {
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((current) => current + 1), []);
  return <GraphCanvasView key={generation} {...props} />;
}
