"use client";

import type cytoscape from "cytoscape";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { collectionColors, edgeStyle, type NodeIconArt } from "@/lib/graph/style";
import { pinnedAfterFailure, savedPositions } from "@/lib/graph/pins";
import { toElements } from "@/lib/graph/elements";
import type { GraphData, GraphEdgeKind } from "@/lib/graph/types";
import {
  type Body,
  centerOf,
  DEFAULT_FORCES,
  type GraphForces,
  type Point,
  restingForces,
  type Spring,
  stepForces,
} from "@/lib/graph/forces";
import { CornersOutIcon } from "@/components/icons/corners-out";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { IconButton } from "@/components/shell/ui";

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
  /** El grafo local ignora las posiciones fijas (y no se edita). */
  ignorePositions?: boolean;
  /** El GM edita el grafo (ya incluye «escritorio, sin Ver como…»). */
  canEdit?: boolean;
  /** Modo «Conectar»: arrastrar de un nodo a otro crea una conexión; no se navega. */
  connectMode?: boolean;
  /** Nodos que el GM arrastró (se agrupan unos 400 ms antes de avisar). */
  /** Devuelve `false` si no se pudo guardar: el lienzo vuelve a como estaba. */
  onPin?(nodes: { id: string; x: number; y: number }[]): Promise<boolean>;
  onConnect?(sourceId: string, targetId: string): void;
  /** Clic en una línea manual (su id de arista). */
  onEdgeTap?(edgeId: string): void;
  onUnpin?(pageId: string): void;
  /** La imagen de cada página, por id. */
  images?: Readonly<Record<string, string>> | undefined;
  /** Las uniones con más peso, más gruesas. */
  thickness?: boolean;
  /** Las físicas (sin ellas, nada se mueve solo). */
  forces?: GraphForces | null;
  /** Cada vez que cambia, el grafo se vuelve a acomodar. */
  arrangement?: number;
  /** Los botones de acercar, alejar y encuadrar. */
  zoomButtons?: boolean;
  /** Dentro de una pantalla que se desplaza: la rueda del ratón no acerca. */
  embedded?: boolean;
};

/** Los colores del tema que usa el lienzo (variables CSS `--wiki-*`). */
type GraphTheme = { bg: string; accent: string; text: string; muted: string; border: string };

const FALLBACK_THEME: GraphTheme = {
  bg: "#090f1a",
  accent: "#e2a44f",
  text: "#ebe8df",
  muted: "#98a6bc",
  border: "#34486a",
};

// Por encima de este número de nodos el layout usa la calidad «draft»: rápida, pero encima las páginas que cuelgan de la misma.
const BIG_GRAPH = 600;
// Tamaño desde el que una página cuenta como centro de su grupo.
const HUB_SIZE = 40;
// Desde este número de páginas los nombres se muestran solo al acercarse.
const CROWDED_GRAPH = 80;
// Con pocos nodos se publican sus posiciones en pantalla (las usa Playwright).
const POSITIONS_MAX_NODES = 200;
// Opacidad de las aristas atenuadas (las menciones).
const MUTED_EDGE_OPACITY = 0.45;
// Tiempo que se espera tras el último arrastre antes de guardar las posiciones fijadas.
const PIN_DEBOUNCE_MS = 400;
// Los elementos temporales de la línea fantasma del modo «Conectar».
const GHOST_NODE = "__ghost-node";
const GHOST_EDGE = "__ghost-edge";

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

function buildStyle(theme: GraphTheme, crowded: boolean): cytoscape.StylesheetJson {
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
        // De lejos las etiquetas solo estorban: con muchas páginas aparecen al acercarse. (Cytoscape redondea el zoom
        // hacia arriba a 0,5 / 1 / 2: por eso el mínimo pasa el tamaño de la letra.)
        "min-zoomed-font-size": crowded ? 11 : 7,
      },
    },
    // Las páginas con más conexiones conservan su nombre desde más lejos: sirven para ubicarse
    {
      selector: `node[size >= ${HUB_SIZE}]`,
      style: {
        "font-size": 15,
        "min-zoomed-font-size": 5,
        "text-max-width": "180px",
        "z-index": 10,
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
    // La imagen de la página llena el círculo
    {
      selector: "node[image]",
      style: {
        "background-image": "data(image)",
        "background-width": "100%",
        "background-height": "100%",
        "background-fit": "cover",
        "background-clip": "node",
        "border-width": 2,
        "border-color": "data(color)",
      },
    },
    { selector: 'node[kind = "folder"]', style: { shape: "round-rectangle" } },
    {
      selector: "node.focus",
      style: { "border-width": 4, "border-color": theme.accent },
    },
    // Un nodo con posición fija: borde grueso y claro
    {
      selector: "node.pinned",
      style: { "border-width": 3, "border-color": theme.text },
    },
    {
      selector: "node.focus.pinned",
      style: { "border-width": 4, "border-color": theme.accent },
    },
    {
      selector: "node.ghost",
      style: {
        width: 1,
        height: 1,
        opacity: 0,
        label: "",
        events: "no",
      },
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
    // Conexión manual: color y flecha propios; punteada si solo la ve el GM
    {
      selector: 'edge[kind = "manual"]',
      style: {
        "line-color": "data(color)",
        opacity: 1,
        "curve-style": "bezier",
        "target-arrow-shape": "none",
        "target-arrow-color": "data(color)",
        label: "data(label)",
        color: theme.muted,
        "font-size": 9,
        "text-rotation": "autorotate",
        "text-background-color": theme.bg,
        "text-background-opacity": 0.8,
        "min-zoomed-font-size": 8,
        "overlay-padding": 8,
      },
    },
    {
      selector: 'edge[kind = "manual"][arrow = "triangle"]',
      style: { "target-arrow-shape": "triangle" },
    },
    { selector: "edge.hidden-manual", style: { "line-style": "dashed" } },
    {
      selector: "edge.ghost",
      style: {
        width: 2,
        "line-color": theme.accent,
        "line-style": "dashed",
        opacity: 0.8,
        "curve-style": "straight",
        events: "no",
      },
    },
  ];
}

/** ¿Cambió alguna fuerza de fábrica? Entonces el acomodo inicial no alcanza: hay que moverlo. */
const hasOwnForces = (forces: GraphForces | null) =>
  forces !== null &&
  (Object.keys(DEFAULT_FORCES) as (keyof GraphForces)[]).some(
    (key) => forces[key] !== DEFAULT_FORCES[key],
  );

// `fcose` se registra una sola vez en la vida de la página.
let fcoseRegistered = false;

const isTouchDevice = () => window.matchMedia("(pointer: coarse)").matches;

function GraphCanvasView({
  data: incoming,
  enabledKinds,
  worldSlug,
  focusId,
  onHover,
  onSelect,
  ignorePositions = false,
  canEdit = false,
  connectMode = false,
  onPin,
  onConnect,
  onEdgeTap,
  onUnpin,
  images,
  thickness = false,
  forces = null,
  arrangement = 0,
  zoomButtons = false,
  embedded = false,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [cy, setCy] = useState<cytoscape.Core | null>(null);
  const themeRef = useRef<GraphTheme | null>(null);
  // Los trazos de la galería de íconos: llegan junto con Cytoscape
  const iconPaths = useRef<NodeIconArt["paths"] | null>(null);
  // El nodo fijado que está seleccionado (para el botón «Soltar»)
  const [selectedPinned, setSelectedPinned] = useState<{ id: string; title: string } | null>(null);
  // Cómo estaba el lienzo la última vez que se armó: si no cambió nada estructural no se vuelve a acomodar
  const lastRun = useRef<{
    nodeKey: string;
    kindsKey: string;
    focus: string | null;
    arrangement: number;
  } | null>(null);
  // El punto de reposo del último acomodo (las físicas parten de ahí) y cómo moverlas
  const rest = useRef<{ forces: Map<string, Point>; center: Point } | null>(null);
  const warmUp = useRef<(heat: number, fit?: boolean) => void>(() => undefined);
  const forcesRef = useRef(forces);

  const data = useMemo(
    () => (ignorePositions ? { ...incoming, positions: {} } : incoming),
    [incoming, ignorePositions],
  );

  // Lo último que llegó por props, para los manejadores que se enlazan una sola vez
  const latest = useRef({
    data,
    enabledKinds,
    worldSlug,
    onHover,
    onSelect,
    canEdit,
    connectMode,
    onPin,
    onConnect,
    onEdgeTap,
  });
  useEffect(() => {
    latest.current = {
      data,
      enabledKinds,
      worldSlug,
      onHover,
      onSelect,
      canEdit,
      connectMode,
      onPin,
      onConnect,
      onEdgeTap,
    };
  });

  /** Publica los ids de los nodos fijados (los lee Playwright) y el nodo fijado seleccionado. */
  const publishPinned = useCallback((instance: cytoscape.Core) => {
    const container = containerRef.current;
    if (!container || instance.destroyed()) return;
    container.dataset.graphPinned = instance
      .nodes(".pinned")
      .map((node) => node.id())
      .join(",");
    const selected = instance.nodes(":selected").not(".ghost");
    const only =
      selected.length === 1 && selected.first().hasClass("pinned") ? selected.first() : null;
    setSelectedPinned(only ? { id: only.id(), title: String(only.data("label") ?? "") } : null);
  }, []);

  // La instancia de Cytoscape: se crea al montar y se destruye al desmontar.
  useEffect(() => {
    let cancelled = false;
    let instance: cytoscape.Core | null = null;
    void (async () => {
      let modules;
      try {
        modules = await Promise.all([
          import("cytoscape"),
          import("cytoscape-fcose"),
          import("@/lib/theme/page-icon-art"),
        ]);
      } catch {
        // Sin las librerías no hay lienzo: queda marcado para quien lo observe
        if (!cancelled && containerRef.current) containerRef.current.dataset.graphReady = "error";
        return;
      }
      const [{ default: cytoscapeLib }, { default: fcose }, { PAGE_ICON_ART }] = modules;
      iconPaths.current = PAGE_ICON_ART;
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
        userZoomingEnabled: !embedded,
      });
      setCy(instance);
    })();
    return () => {
      cancelled = true;
      instance?.destroy();
    };
  }, [embedded]);

  const crowded = data.nodes.length > CROWDED_GRAPH;

  // Los colores del tema: se leen al montar y cuando cambia el atributo `style` o `class` de <html>.
  useEffect(() => {
    if (!cy || cy.destroyed()) return;
    const apply = () => {
      const theme = readTheme();
      themeRef.current = theme;
      cy.style(buildStyle(theme, crowded));
      // Los colores de las colecciones dependen del fondo: se recalculan sin tocar el layout
      const { data: current, enabledKinds: kinds, worldSlug: slug } = latest.current;
      const colors = collectionColors(current.collections, theme);
      const { nodes } = toElements(current, {
        enabledKinds: kinds,
        worldSlug: slug,
        // El ícono va del color del fondo: todo color de nodo contrasta con él
        iconArt: iconPaths.current ? { paths: iconPaths.current, ink: theme.bg } : undefined,
        colors,
        fallbackColor: theme.muted,
      });
      cy.batch(() => {
        for (const node of nodes) {
          const id = node.data.id;
          if (!id) continue;
          const element = cy.getElementById(id);
          element.data("color", node.data.color);
          if (node.data.icon) element.data("icon", node.data.icon);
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
  }, [cy, crowded]);

  // Los elementos y el layout: se recrean cuando cambian los datos o los tipos de arista.
  useEffect(() => {
    const container = containerRef.current;
    if (!cy || cy.destroyed() || !container) return;
    const theme = themeRef.current ?? readTheme();
    const colors = collectionColors(data.collections, theme);
    const { nodes, edges } = toElements(data, {
      enabledKinds,
      worldSlug,
      iconArt: iconPaths.current ? { paths: iconPaths.current, ink: theme.bg } : undefined,
      colors,
      fallbackColor: theme.muted,
      images,
      thickness,
    });

    const publishPositions = () => {
      if (cy.destroyed()) return;
      if (cy.nodes().not(".ghost").length > POSITIONS_MAX_NODES) {
        delete container.dataset.nodePositions;
        return;
      }
      // Píxeles dentro del contenedor (esquina superior izquierda = 0, 0)
      const positions: Record<string, [number, number]> = {};
      cy.nodes()
        .not(".ghost")
        .forEach((node) => {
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

    container.dataset.graphNodes = String(nodes.length);
    container.dataset.graphEdges = String(edges.length);

    // Si solo cambiaron las aristas o las posiciones fijas (se fijó un nodo, se creó una conexión), los demás nodos
    // se quedan donde están: no se acomoda todo el grafo en cada arrastre.
    const nodeKey = nodes.map((node) => node.data.id).join("|");
    const kindsKey = [...enabledKinds].sort().join(",");
    const previous = lastRun.current;
    const reuse =
      previous !== null &&
      previous.nodeKey === nodeKey &&
      previous.kindsKey === kindsKey &&
      previous.focus === (focusId ?? null) &&
      previous.arrangement === arrangement &&
      cy.nodes().not(".ghost").length === nodes.length;
    const oldPositions = new Map<string, { x: number; y: number }>();
    if (reuse) {
      cy.nodes()
        .not(".ghost")
        .forEach((node) => {
          oldPositions.set(node.id(), { ...node.position() });
        });
    }
    const wasSelected = cy.nodes(":selected").map((node) => node.id());
    lastRun.current = { nodeKey, kindsKey, focus: focusId ?? null, arrangement };
    if (!reuse) rest.current = null;

    cy.batch(() => {
      cy.elements().remove();
      cy.add([
        ...nodes.map((node) => {
          const keep = reuse && !node.position ? oldPositions.get(node.data.id ?? "") : undefined;
          return { ...node, ...(keep ? { position: keep } : {}), group: "nodes" as const };
        }),
        ...edges.map((edge) => ({ ...edge, group: "edges" as const })),
      ]);
      if (focusId) cy.getElementById(focusId).addClass("focus");
      for (const id of wasSelected) cy.getElementById(id).select();
    });
    publishPinned(cy);

    cy.on("pan zoom position", schedulePositions);

    if (reuse) {
      container.dataset.graphReady = "true";
      publishPositions();
      return () => {
        cy.off("pan zoom position", schedulePositions);
        if (frame) cancelAnimationFrame(frame);
      };
    }
    container.dataset.graphReady = "false";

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
    // Los nodos fijados se quedan en su sitio y los demás se acomodan alrededor
    const fixedNodeConstraint = savedPositions(nodes);
    const layout = cy.layout({
      name: "fcose",
      quality: big ? "draft" : "default",
      animate: false,
      randomize: true,
      ...(fixedNodeConstraint.length > 0 ? { fixedNodeConstraint } : {}),
      fit: true,
      padding: 30,
      nodeDimensionsIncludeLabels: false,
    } as cytoscape.LayoutOptions);
    let stopped = false;
    layout.one("layoutstop", () => {
      if (stopped || cy.destroyed()) return;
      // La calidad «draft» de fcose (grafos grandes) no ejecuta `coseLayout` e ignora `fixedNodeConstraint`: las posiciones
      // guardadas se vuelven a poner a mano. Se usan las copias de antes del layout: Cytoscape guarda la referencia a
      // `node.position` y el layout la reescribe.
      if (fixedNodeConstraint.length > 0) {
        cy.batch(() => {
          for (const { nodeId, position } of fixedNodeConstraint) {
            cy.getElementById(nodeId).position({ ...position });
          }
        });
        cy.fit(undefined, 30);
      }
      container.dataset.graphReady = "true";
      publishPositions();
      if (hasOwnForces(forcesRef.current)) warmUp.current(0.8, true);
    });
    layout.run();

    return () => {
      stopped = true;
      layout.stop();
      cy.off("pan zoom position", schedulePositions);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [cy, data, enabledKinds, worldSlug, focusId, publishPinned, images, thickness, arrangement]);

  // Las físicas: un cuadro tras otro hasta enfriarse. El acomodo de `fcose` es el punto de reposo.
  const physics = forces !== null;
  useEffect(() => {
    if (!cy || cy.destroyed() || !physics) return;
    let frame = 0;
    let heat = 0;
    let fitAtEnd = false;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => {
      const nodes: cytoscape.NodeSingular[] = [];
      cy.nodes().forEach((node) => {
        if (!node.hasClass("ghost")) nodes.push(node);
      });
      const index = new Map(nodes.map((node, at) => [node.id(), at]));
      const springs: Spring[] = [];
      cy.edges()
        .not(".ghost")
        .forEach((edge) => {
          const a = index.get(edge.source().id());
          const b = index.get(edge.target().id());
          if (a === undefined || b === undefined) return;
          springs.push({ a, b, weight: Number(edge.data("weight")) || 1 });
        });
      return { nodes, springs };
    };
    const takeRest = () => {
      const { nodes, springs } = read();
      const points = nodes.map((node) => ({ ...node.position() }));
      const center = centerOf(points);
      const resting = restingForces(points, springs, center);
      rest.current = {
        center,
        forces: new Map(nodes.map((node, at) => [node.id(), resting[at]!])),
      };
      return rest.current;
    };
    const speeds = new Map<string, Point>();
    const advance = () => {
      const base = rest.current ?? takeRest();
      const { nodes, springs } = read();
      const bodies: Body[] = nodes.map((node) => {
        const speed = speeds.get(node.id());
        return {
          ...node.position(),
          vx: speed?.x ?? 0,
          vy: speed?.y ?? 0,
          fixed: node.grabbed() || node.hasClass("pinned"),
        };
      });
      const resting = nodes.map((node) => base.forces.get(node.id()) ?? { x: 0, y: 0 });
      heat = stepForces(
        bodies,
        springs,
        forcesRef.current ?? DEFAULT_FORCES,
        base.center,
        resting,
        heat,
      );
      cy.batch(() =>
        nodes.forEach((node, at) => {
          const body = bodies[at]!;
          speeds.set(node.id(), { x: body.vx, y: body.vy });
          if (!body.fixed) node.position({ x: body.x, y: body.y });
        }),
      );
    };
    const finish = () => {
      speeds.clear();
      if (fitAtEnd) cy.fit(undefined, 30);
      fitAtEnd = false;
    };
    const tick = () => {
      frame = 0;
      if (cy.destroyed()) return;
      advance();
      if (heat > 0) frame = requestAnimationFrame(tick);
      else finish();
    };
    warmUp.current = (warmth, fit = false) => {
      heat = Math.max(heat, warmth);
      fitAtEnd ||= fit;
      if (still.matches) {
        // Quien pidió menos movimiento ve el resultado de una vez
        while (heat > 0) advance();
        finish();
      } else if (!frame) frame = requestAnimationFrame(tick);
    };
    const onGrab = () => {
      if (!rest.current) takeRest();
    };
    const onDrag = () => warmUp.current(0.4);
    cy.on("grab", "node", onGrab);
    cy.on("drag", "node", onDrag);
    if (hasOwnForces(forcesRef.current)) warmUp.current(0.8, true);
    return () => {
      cancelAnimationFrame(frame);
      warmUp.current = () => undefined;
      if (cy.destroyed()) return;
      cy.off("grab", "node", onGrab);
      cy.off("drag", "node", onDrag);
    };
  }, [cy, physics]);

  // Al mover una fuerza el grafo se vuelve a calentar (al montar no: ya está acomodado)
  useEffect(() => {
    const changed = forcesRef.current !== forces && forcesRef.current !== null;
    forcesRef.current = forces;
    if (changed && forces) warmUp.current(0.8, true);
  }, [forces]);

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
      if (isTouchDevice() || latest.current.connectMode) return;
      latest.current.onHover(clientPoint(event.target as cytoscape.NodeSingular));
    };
    const onOut = () => {
      container.style.cursor = "";
      if (isTouchDevice()) return;
      latest.current.onHover(null);
    };
    // Un arrastre no cuenta como clic: no abre la página
    let dragged = false;
    const onGrab = () => {
      dragged = false;
    };
    const onDrag = () => {
      dragged = true;
    };
    const onTap = (event: cytoscape.EventObject) => {
      if (latest.current.connectMode || dragged) return;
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
    cy.on("tapstart", "node", onGrab);
    cy.on("drag", "node", onDrag);
    return () => {
      cy.off("tapstart", "node", onGrab);
      cy.off("drag", "node", onDrag);
      container.style.cursor = "";
      cy.off("mouseover", "node", onOver);
      cy.off("mouseout", "node", onOut);
      cy.off("tap", "node", onTap);
      cy.off("grab viewport", onMove);
    };
  }, [cy]);

  // El tamaño del contenedor cambia (p. ej. al abrirse el panel de la conexión): Cytoscape debe enterarse.
  useEffect(() => {
    const container = containerRef.current;
    if (!cy || cy.destroyed() || !container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (!cy.destroyed()) cy.resize();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [cy]);

  // Seleccionar un nodo fijado muestra «Soltar»; el clic derecho lo selecciona sin abrir la página.
  useEffect(() => {
    const container = containerRef.current;
    if (!cy || cy.destroyed() || !container) return;
    const onSelection = () => publishPinned(cy);
    const onRightClick = (event: cytoscape.EventObject) => {
      cy.elements(":selected").unselect();
      (event.target as cytoscape.NodeSingular).select();
    };
    const noMenu = (event: Event) => event.preventDefault();
    cy.on("select unselect", "node", onSelection);
    if (canEdit) {
      cy.on("cxttap", "node", onRightClick);
      container.addEventListener("contextmenu", noMenu);
    }
    return () => {
      cy.off("select unselect", "node", onSelection);
      cy.off("cxttap", "node", onRightClick);
      container.removeEventListener("contextmenu", noMenu);
    };
  }, [cy, canEdit, publishPinned]);

  // Editar: arrastrar fija el nodo, «Conectar» une dos nodos y la línea manual se abre con un clic.
  useEffect(() => {
    const container = containerRef.current;
    if (!cy || cy.destroyed() || !container || !canEdit) return;
    const edit = connectMode;

    if (!edit) {
      const pending = new Map<string, { x: number; y: number }>();
      // Dónde estaba cada nodo al agarrarlo, para volver si el guardado falla
      const before = new Map<string, { x: number; y: number }>();
      let timer: number | undefined;
      const onGrabNode = (event: cytoscape.EventObject) => {
        const node = event.target as cytoscape.NodeSingular;
        if (!before.has(node.id())) before.set(node.id(), { ...node.position() });
      };
      const revert = (ids: string[]) => {
        if (cy.destroyed()) return;
        const saved = latest.current.data.positions;
        const keep = pinnedAfterFailure(
          cy.nodes(".pinned").map((node) => node.id()),
          ids,
          saved,
        );
        for (const id of ids) {
          const node = cy.getElementById(id);
          if (node.empty()) continue;
          const back = saved[id] ?? before.get(id);
          if (back) node.position({ ...back });
          if (!keep.has(id)) node.removeClass("pinned");
        }
        publishPinned(cy);
      };
      const flush = () => {
        window.clearTimeout(timer);
        if (pending.size === 0) return;
        const nodes = [...pending].map(([id, point]) => ({
          id,
          x: Math.round(point.x * 10) / 10,
          y: Math.round(point.y * 10) / 10,
        }));
        pending.clear();
        const ids = nodes.map((node) => node.id);
        void Promise.resolve(latest.current.onPin?.(nodes) ?? true)
          .catch(() => false)
          .then((ok) => {
            if (!ok) revert(ids);
            for (const id of ids) before.delete(id);
          });
      };
      const onDragFree = (event: cytoscape.EventObject) => {
        const node = event.target as cytoscape.NodeSingular;
        pending.set(node.id(), { ...node.position() });
        node.addClass("pinned");
        publishPinned(cy);
        window.clearTimeout(timer);
        timer = window.setTimeout(flush, PIN_DEBOUNCE_MS);
      };
      const onEdge = (event: cytoscape.EventObject) =>
        latest.current.onEdgeTap?.((event.target as cytoscape.EdgeSingular).id());
      cy.on("grab", "node", onGrabNode);
      cy.on("dragfree", "node", onDragFree);
      cy.on("tap", 'edge[kind = "manual"]', onEdge);
      return () => {
        cy.off("grab", "node", onGrabNode);
        cy.off("dragfree", "node", onDragFree);
        cy.off("tap", 'edge[kind = "manual"]', onEdge);
        flush();
      };
    }

    // Modo «Conectar»: los nodos no se arrastran; se dibuja una línea fantasma desde el nodo de origen.
    cy.autoungrabify(true);
    let source: cytoscape.NodeSingular | null = null;
    const clearGhost = () => {
      cy.getElementById(GHOST_EDGE).remove();
      cy.getElementById(GHOST_NODE).remove();
      source = null;
    };
    const onStart = (event: cytoscape.EventObject) => {
      clearGhost();
      source = event.target as cytoscape.NodeSingular;
      cy.add([
        {
          group: "nodes",
          data: { id: GHOST_NODE },
          position: { ...event.position },
          classes: "ghost",
        },
        {
          group: "edges",
          data: { id: GHOST_EDGE, source: source.id(), target: GHOST_NODE },
          classes: "ghost",
        },
      ]);
    };
    const onMove = (event: cytoscape.EventObject) => {
      if (source) cy.getElementById(GHOST_NODE).position({ ...event.position });
    };
    const onEnd = (event: cytoscape.EventObject) => {
      const from = source;
      const over = event.target as cytoscape.SingularElementArgument | cytoscape.Core;
      clearGhost();
      if (!from || over === cy || !("isNode" in over) || !over.isNode()) return;
      if (over.id() === from.id()) return;
      latest.current.onConnect?.(from.id(), over.id());
    };
    cy.on("tapstart", "node", onStart);
    cy.on("tapdrag", onMove);
    cy.on("tapend", onEnd);
    return () => {
      cy.off("tapstart", "node", onStart);
      cy.off("tapdrag", onMove);
      cy.off("tapend", onEnd);
      clearGhost();
      cy.autoungrabify(false);
    };
  }, [cy, canEdit, connectMode, publishPinned]);

  const zoom = (factor: number) =>
    cy?.zoom({
      level: cy.zoom() * factor,
      renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
    });

  return (
    <div className="relative h-full min-h-[24rem] w-full">
      <div
        ref={containerRef}
        role="img"
        aria-label={es.graph.canvasLabel(data.nodes.length)}
        className="h-full min-h-[24rem] w-full"
      />
      {canEdit && selectedPinned && (
        <button
          type="button"
          aria-label={es.graph.unpinLabel(selectedPinned.title)}
          onClick={() => onUnpin?.(selectedPinned.id)}
          className="border-wiki-border bg-wiki-panel text-wiki-link rounded-wiki absolute top-2 left-2 z-10 border px-2 py-1 text-sm hover:underline"
        >
          {es.graph.unpin}
        </button>
      )}
      {zoomButtons && cy && (
        <div
          role="group"
          aria-label={es.graph.zoom.label}
          className="wiki-float absolute right-2 bottom-2 z-10 flex p-0.5"
        >
          <IconButton small icon={PlusIcon} label={es.graph.zoom.in} onClick={() => zoom(1.3)} />
          <IconButton
            small
            icon={MinusIcon}
            label={es.graph.zoom.out}
            onClick={() => zoom(1 / 1.3)}
          />
          <IconButton
            small
            icon={CornersOutIcon}
            label={es.graph.zoom.fit}
            onClick={() => cy.fit(undefined, 30)}
          />
        </div>
      )}
    </div>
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
