"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { ArrowSquareOutIcon } from "@/components/icons/arrow-square-out";
import { ArrowUUpLeftIcon } from "@/components/icons/arrow-u-up-left";
import { ArrowUUpRightIcon } from "@/components/icons/arrow-u-up-right";
import { CornersOutIcon } from "@/components/icons/corners-out";
import { CursorIcon } from "@/components/icons/cursor";
import { GraphIcon } from "@/components/icons/graph";
import { ListIcon } from "@/components/icons/list";
import { MinusIcon } from "@/components/icons/minus";
import { PathIcon } from "@/components/icons/path";
import { PlusIcon } from "@/components/icons/plus";
import { SparkleIcon } from "@/components/icons/sparkle";
import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import { es } from "@/i18n/es";
import { CARD_DRAG_TYPE, isCardAddress, newId } from "@/lib/surface/card";
import { rectsOverlap } from "@/lib/surface/geometry";
import { emptyHistory, record, redo, undo, type SurfaceOp } from "@/lib/surface/history";
import { tidyTree } from "@/lib/surface/layout";
import {
  directionOf,
  relationOf,
  relationsOf,
  type RelationId,
  type TemplateId,
} from "@/lib/surface/templates";
import type {
  EdgeChanges,
  NodeMove,
  Point,
  Rect,
  Size,
  SurfaceEdge,
  SurfaceNode,
} from "@/lib/surface/types";
import {
  fitView,
  panBy,
  pinchView,
  revealRect,
  dropPoint,
  screenToWorld,
  wheelFactor,
  zoomAt,
  type View,
} from "@/lib/surface/viewport";
import { FIELD_CLASS, SurfaceButton } from "./controls";
import { EdgeForm } from "./edge-form";
import { EdgeLayer } from "./edge-layer";
import { SurfaceList } from "./surface-list";
import { SurfaceNodeShell, type NodeState } from "./surface-node";

export type { NodeState };

export type SurfaceViewProps<N extends SurfaceNode, E extends SurfaceEdge> = {
  nodes: N[];
  edges: E[];
  /** Dibuja la tarjeta o la nota. Conviene una función estable (fuera del componente o useCallback). */
  renderNode: (node: N, state: NodeState) => ReactNode;
  /** Con plantilla es un árbol de relaciones; sin plantilla, un lienzo. */
  template?: TemplateId | null;
  readOnly?: boolean;
  // El componente no guarda nada: quien lo usa aplica cada cambio a `nodes` y `edges` en el acto.
  onMove?: (moves: NodeMove[]) => void;
  /** El `id` viene puesto (uuid): hay que respetarlo para que deshacer funcione. */
  onConnect?: (edge: E) => void;
  onRemove?: (removed: { nodeIds: string[]; edgeIds: string[] }) => void;
  /** Volver a poner lo quitado (deshacer). Sin esto, quitar tarjetas no se puede deshacer. */
  onRestore?: (restored: { nodes: N[]; edges: E[] }) => void;
  onEditEdge?: (id: string, changes: EdgeChanges) => void;
  onDropCard?: (address: string, at: Point) => void;
  onOpen?: (id: string) => void;
  /** Botones propios del contenedor («Tarjeta», «Nota»…), al principio de la barra. */
  toolbar?: ReactNode;
  className?: string;
};

type Gesture =
  | { type: "pan"; start: Point; view: View; moved: boolean }
  | {
      type: "node";
      start: Point;
      moved: boolean;
      id: string;
      additive: boolean;
      origin: NodeMove[];
    }
  | { type: "link"; start: Point; moved: boolean; id: string }
  | { type: "edge"; start: Point; moved: boolean; id: string }
  | { type: "marquee"; start: Point; moved: boolean }
  | { type: "pinch"; view: View; from: [Point, Point]; ids: [number, number] };

const DEFAULT_SIZE: Size = { w: 160, h: 56 };
const DOUBLE_TAP_MS = 350;
const EMPTY = new Set<string>();

export function SurfaceView<N extends SurfaceNode, E extends SurfaceEdge>({
  nodes,
  edges,
  renderNode,
  template = null,
  readOnly = false,
  onMove,
  onConnect,
  onRemove,
  onRestore,
  onEditEdge,
  onDropCard,
  onOpen,
  toolbar,
  className = "",
}: SurfaceViewProps<N, E>) {
  const t = es.surface;
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  const [sizes, setSizes] = useState<Map<string, Size>>(() => new Map());
  /** null = «ver todo»: el encuadre se calcula solo hasta que la persona toca algo. */
  const [chosenView, setView] = useState<View | null>(null);
  const [selection, setSelection] = useState<Set<string>>(EMPTY);
  const [edgeId, setEdgeId] = useState<string | null>(null);
  const [connect, setConnect] = useState<{ from: string | null } | null>(null);
  const [multi, setMulti] = useState(false);
  const [listMode, setListMode] = useState(false);
  const [drag, setDrag] = useState<Map<string, Point> | null>(null);
  const [ghost, setGhost] = useState<{ from: string; to: Point } | null>(null);
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [history, setHistory] = useState(emptyHistory);
  const [chosenRelation, setRelation] = useState<RelationId | null>(null);
  const [message, setMessage] = useState("");
  const [dropping, setDropping] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const lastTap = useRef({ id: "", at: 0 });
  const nodeObserver = useRef<ResizeObserver | null>(null);

  const canEdit = !readOnly;
  const canConnect = canEdit && !!onConnect;
  const canRemove = canEdit && !!onRemove;

  const rects = new Map<string, Rect>(
    nodes.map((n) => {
      const moved = drag?.get(n.id);
      const s = sizes.get(n.id) ?? DEFAULT_SIZE;
      return [n.id, { x: moved?.x ?? n.x, y: moved?.y ?? n.y, w: s.w, h: s.h }];
    }),
  );
  const titles = new Map(nodes.map((n) => [n.id, n.title]));
  const view = chosenView ?? fitView([...rects.values()], size);
  const selected = new Set([...selection].filter((id) => titles.has(id)));
  const edge = edges.find((e) => e.id === edgeId) ?? null;
  const relation =
    relationOf(template, chosenRelation) ?? (template ? relationsOf(template)[0] : undefined);

  /** Deja fijo el encuadre actual. Sin medidas todavía, «ver todo» sigue calculándose solo. */
  function freeze() {
    if (size.w) setView(view);
  }

  // ── Medidas ─────────────────────────────────────────────────────────────────────────────────
  const stage = useCallback((element: HTMLDivElement | null) => {
    stageRef.current = element;
    if (!element) return;
    const read = () => setSize({ w: element.clientWidth, h: element.clientHeight });
    // Se mide ya: el observador recién avisa con el próximo dibujo
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const measure = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    nodeObserver.current ??= new ResizeObserver((entries) => {
      const measured = entries.map((entry) => entry.target as HTMLElement); // solo se observan divs
      setSizes((previous) => {
        const next = new Map(previous);
        for (const el of measured)
          if (el.offsetWidth) next.set(el.dataset.node!, { w: el.offsetWidth, h: el.offsetHeight });
        return next;
      });
    });
    nodeObserver.current.observe(element);
    return () => nodeObserver.current?.unobserve(element);
  }, []);

  // La rueda necesita un listener no pasivo para que no se desplace la página
  const onWheel = useRef<(event: WheelEvent) => void>(() => {});
  useEffect(() => {
    onWheel.current = (event) => {
      event.preventDefault();
      const factor = wheelFactor(event.deltaY, event.deltaMode, event.ctrlKey);
      setView((v) => zoomAt(v ?? view, localPoint(event), factor));
    };
  });
  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const listener = (event: WheelEvent) => onWheel.current(event);
    element.addEventListener("wheel", listener, { passive: false });
    return () => element.removeEventListener("wheel", listener);
  }, [listMode]);

  function localPoint(event: { clientX: number; clientY: number }): Point {
    const box = stageRef.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  // ── Cambios (todos pasan por acá, para poder deshacerlos) ───────────────────────────────────
  function apply(op: SurfaceOp) {
    switch (op.type) {
      case "move":
        onMove?.(op.after);
        break;
      case "edit":
        onEditEdge?.(op.id, op.after);
        break;
      case "remove":
        onRemove?.({ nodeIds: op.nodes.map((n) => n.id), edgeIds: op.edges.map((e) => e.id) });
        break;
      case "add":
        // Son los mismos objetos que salieron de `nodes` y `edges`, con sus campos propios
        if (op.nodes.length) onRestore?.({ nodes: op.nodes as N[], edges: op.edges as E[] });
        else for (const e of op.edges) onConnect?.(e as E);
    }
  }

  function commit(op: SurfaceOp) {
    apply(op);
    setHistory((h) => record(h, op));
  }

  function step(direction: typeof undo) {
    const result = direction(history);
    if (!result || !canEdit) return;
    apply(result.apply);
    setHistory(result.history);
  }

  function move(after: NodeMove[]) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const changed = after.filter((m) => {
      const n = byId.get(m.id);
      return n && (n.x !== m.x || n.y !== m.y);
    });
    if (!onMove || changed.length === 0) return;
    const before = changed.map((m) => {
      const n = byId.get(m.id)!;
      return { id: n.id, x: n.x, y: n.y };
    });
    commit({ type: "move", before, after: changed });
  }

  function link(from: string, to: string) {
    if (!canConnect || from === to || !titles.has(from) || !titles.has(to)) return;
    const existing = edges.find(
      (e) => (e.from === from && e.to === to) || (e.from === to && e.to === from),
    );
    setSelection(EMPTY);
    if (existing) {
      setEdgeId(existing.id);
      setMessage(t.alreadyConnected);
      return;
    }
    const created: SurfaceEdge = {
      id: newId(),
      from,
      to,
      label: "",
      type: relation?.id ?? null,
      color: null,
      direction: relation ? directionOf(relation) : "forward",
    };
    commit({ type: "add", nodes: [], edges: [created] });
    setEdgeId(created.id);
    setMessage(t.connected(titles.get(from)!, titles.get(to)!));
  }

  function remove(nodeIds: Set<string>, edgeIds: Set<string> = EMPTY) {
    if (!canRemove) return;
    const goneNodes = nodes.filter((n) => nodeIds.has(n.id));
    const goneEdges = edges.filter(
      (e) => edgeIds.has(e.id) || nodeIds.has(e.from) || nodeIds.has(e.to),
    );
    if (!goneNodes.length && !goneEdges.length) return;
    const op: SurfaceOp = { type: "remove", nodes: goneNodes, edges: goneEdges };
    const reversible = goneNodes.length ? !!onRestore : !!onConnect;
    if (reversible) commit(op);
    else apply(op);
    setSelection(EMPTY);
    setEdgeId(null);
    setMessage(t.removed);
  }

  function editEdge(id: string, changes: EdgeChanges) {
    const current = edges.find((e) => e.id === id);
    if (!current || !canEdit || !onEditEdge) return;
    const before = Object.fromEntries(
      // Las claves de `changes` son campos de la conexión
      (Object.keys(changes) as (keyof EdgeChanges)[]).map((k) => [k, current[k] ?? null]),
    ) as EdgeChanges;
    commit({ type: "edit", id, before, after: changes });
  }

  function tidy() {
    const list = nodes.map((n) => ({ id: n.id, ...rects.get(n.id)! }));
    move(tidyTree(list, edges, template));
    setView(null);
  }

  // ── Selección y conexión ────────────────────────────────────────────────────────────────────
  function selectEdge(id: string) {
    if (!canEdit) return;
    setSelection(EMPTY);
    setEdgeId(id);
  }

  function toggle(id: string) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelection(next);
    setEdgeId(null);
  }

  function pick(id: string) {
    if (!connect?.from) {
      setConnect({ from: id });
      setEdgeId(null);
      return;
    }
    if (connect.from === id) return;
    link(connect.from, id);
    setConnect(null);
  }

  function clear() {
    setSelection(EMPTY);
    setEdgeId(null);
    setConnect(null);
  }

  // ── Puntero ─────────────────────────────────────────────────────────────────────────────────
  function cancelGesture() {
    gesture.current = null;
    setDrag(null);
    setGhost(null);
    setMarquee(null);
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 && event.button !== 1) return;
    const target = event.target as HTMLElement; // dentro de la superficie solo hay elementos
    if (target.closest("input,textarea,select,a,[data-surface-nodrag]")) return;
    const node = target.closest<HTMLElement>("[data-node]");
    if (target.closest("button") && !target.closest("[data-edge]") && node) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    (node ?? event.currentTarget).focus({ preventScroll: true });
    const at = localPoint(event);
    pointers.current.set(event.pointerId, at);
    freeze();

    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.entries()];
      cancelGesture();
      gesture.current = { type: "pinch", view, from: [a![1], b![1]], ids: [a![0], b![0]] };
      return;
    }
    if (pointers.current.size > 2) return;

    const start = at;
    const edgeElement = target.closest("[data-edge]");
    const id = node?.dataset.node;
    if (event.button === 1) gesture.current = { type: "pan", start, view, moved: false };
    else if (id && canConnect && target.closest("[data-handle]"))
      gesture.current = { type: "link", start, id, moved: false };
    else if (id) {
      const additive = event.shiftKey || event.ctrlKey || event.metaKey;
      const group = selected.has(id) ? selected : new Set(additive ? [...selected, id] : [id]);
      const origin = nodes
        .filter((n) => group.has(n.id))
        .map((n) => ({ id: n.id, x: n.x, y: n.y }));
      gesture.current = { type: "node", start, id, additive, origin, moved: false };
    } else if (edgeElement && canEdit)
      gesture.current = {
        type: "edge",
        start,
        id: edgeElement.getAttribute("data-edge")!,
        moved: false,
      };
    else if (canEdit && (event.shiftKey || (multi && event.pointerType === "mouse")))
      gesture.current = { type: "marquee", start, moved: false };
    else gesture.current = { type: "pan", start, view, moved: false };
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    const at = localPoint(event);
    pointers.current.set(event.pointerId, at);
    const g = gesture.current;
    if (!g) return;
    if (g.type === "pinch") {
      const a = pointers.current.get(g.ids[0]);
      const b = pointers.current.get(g.ids[1]);
      if (a && b) setView(pinchView(g.view, g.from, [a, b]));
      return;
    }
    const dx = at.x - g.start.x;
    const dy = at.y - g.start.y;
    if (!g.moved && Math.hypot(dx, dy) < (event.pointerType === "touch" ? 8 : 4)) return;
    g.moved = true;

    if (g.type === "pan") setView(panBy(g.view, dx, dy));
    else if (g.type === "node") {
      if (!canEdit || !onMove) {
        // No se puede mover: el arrastre desplaza la vista, como sobre el fondo
        gesture.current = { type: "pan", start: g.start, view, moved: true };
        return;
      }
      setDrag(new Map(g.origin.map((o) => [o.id, moved(o, dx, dy)])));
    } else if (g.type === "link") setGhost({ from: g.id, to: screenToWorld(view, at) });
    else if (g.type === "marquee") {
      const a = screenToWorld(view, g.start);
      const b = screenToWorld(view, at);
      setMarquee({
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        w: Math.abs(a.x - b.x),
        h: Math.abs(a.y - b.y),
      });
    }
  }

  function moved(origin: NodeMove, dx: number, dy: number): NodeMove {
    return {
      id: origin.id,
      x: Math.round(origin.x + dx / view.z),
      y: Math.round(origin.y + dy / view.z),
    };
  }

  function pointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.delete(event.pointerId)) return;
    const g = gesture.current;
    if (!g) return;
    const cancelled = event.type === "pointercancel";
    if (g.type === "pinch") {
      if (g.ids.includes(event.pointerId)) gesture.current = null;
      return;
    }
    const at = localPoint(event);
    cancelGesture();
    if (cancelled) return;

    if (g.type === "node") {
      if (g.moved) {
        move(g.origin.map((o) => moved(o, at.x - g.start.x, at.y - g.start.y)));
        return;
      }
      const double =
        lastTap.current.id === g.id && event.timeStamp - lastTap.current.at < DOUBLE_TAP_MS;
      lastTap.current = { id: g.id, at: double ? 0 : event.timeStamp };
      if (connect) pick(g.id);
      else if (readOnly || double) onOpen?.(g.id);
      else if (g.additive || multi) toggle(g.id);
      else {
        setSelection(new Set([g.id]));
        setEdgeId(null);
      }
    } else if (g.type === "link") {
      if (!g.moved) {
        setConnect({ from: g.id });
        return;
      }
      const drop = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-node]");
      if (drop && stageRef.current?.contains(drop)) link(g.id, drop.dataset.node!);
    } else if (g.type === "edge") {
      if (!g.moved) selectEdge(g.id);
    } else if (g.type === "marquee") {
      if (!g.moved) return clear();
      const a = screenToWorld(view, g.start);
      const b = screenToWorld(view, at);
      const area = {
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        w: Math.abs(a.x - b.x),
        h: Math.abs(a.y - b.y),
      };
      setSelection(
        new Set([
          ...selected,
          ...[...rects].filter(([, r]) => rectsOverlap(area, r)).map(([id]) => id),
        ]),
      );
      setEdgeId(null);
    } else if (!g.moved) clear();
  }

  // ── Teclado ─────────────────────────────────────────────────────────────────────────────────
  function zoomButton(factor: number) {
    setView(zoomAt(view, { x: size.w / 2, y: size.h / 2 }, factor));
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement; // el foco solo está en elementos
    if (target.closest("input,textarea,select,[contenteditable=true]")) return;
    const id = target.closest<HTMLElement>("[data-node]")?.dataset.node;
    // Lo elegido; o, si el foco está en una tarjeta que no está elegida, esa sola
    const acting = id && !selected.has(id) ? new Set([id]) : selected;
    const handled = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    const key = event.key.toLowerCase();

    if (event.ctrlKey || event.metaKey) {
      if (key === "z") {
        handled();
        step(event.shiftKey ? redo : undo);
      } else if (key === "y") {
        handled();
        step(redo);
      }
      return;
    }
    if (event.altKey) return;

    if (key === "escape") {
      if (!gesture.current && !connect && !edge && !selected.size) return;
      handled();
      cancelGesture();
      clear();
    } else if (key === "+" || key === "=") {
      handled();
      zoomButton(1.3);
    } else if (key === "-") {
      handled();
      zoomButton(1 / 1.3);
    } else if (key === "0") {
      handled();
      setView(null);
    } else if (key.startsWith("arrow")) {
      handled();
      const far = event.shiftKey ? 50 : 10;
      const dx = key === "arrowleft" ? -far : key === "arrowright" ? far : 0;
      const dy = key === "arrowup" ? -far : key === "arrowdown" ? far : 0;
      if (canEdit && onMove && acting.size) {
        freeze();
        move(
          nodes
            .filter((n) => acting.has(n.id))
            .map((n) => ({ id: n.id, x: n.x + dx, y: n.y + dy })),
        );
      } else setView(panBy(view, -dx * 4, -dy * 4));
    } else if (key === "delete" || key === "backspace") {
      if (!canRemove || (!edge && !acting.size)) return;
      handled();
      if (edge && !id) remove(EMPTY, new Set([edge.id]));
      else remove(acting);
      stageRef.current?.focus({ preventScroll: true });
    } else if (id && key === "enter" && target.dataset.node) {
      handled();
      if (connect) pick(id);
      else onOpen?.(id);
    } else if (id && key === " " && target.dataset.node) {
      handled();
      if (connect) pick(id);
      else if (canEdit) toggle(id);
    } else if (id && key === "c" && canConnect) {
      handled();
      pick(id);
    }
  }

  function focused(event: React.FocusEvent<HTMLDivElement>) {
    const id = event.target.dataset.node;
    const rect = id ? rects.get(id) : undefined;
    if (rect && event.target.matches(":focus-visible")) setView(revealRect(view, rect, size));
  }

  // ── Soltar tarjetas ─────────────────────────────────────────────────────────────────────────
  const acceptsDrop = canEdit && !!onDropCard;
  function dragOver(event: DragEvent) {
    if (!acceptsDrop || !event.dataTransfer.types.includes(CARD_DRAG_TYPE)) return;
    event.preventDefault();
    if (!dropping) setDropping(true);
  }
  function dragLeave(event: DragEvent) {
    // relatedTarget: a dónde pasa el cursor (null fuera de la ventana)
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
  }
  function drop(event: DragEvent) {
    setDropping(false);
    if (!acceptsDrop || !event.dataTransfer.types.includes(CARD_DRAG_TYPE)) return;
    event.preventDefault();
    const address = event.dataTransfer.getData(CARD_DRAG_TYPE);
    if (!isCardAddress(address)) return;
    const at = dropPoint(view, localPoint(event), DEFAULT_SIZE);
    freeze();
    onDropCard!(address, at);
  }

  return (
    <div
      className={`bg-wiki-canvas text-wiki-text relative h-full min-h-72 w-full min-w-0 overflow-clip ${className}`}
      onKeyDown={keyDown}
    >
      <p className="sr-only">{t.help}</p>
      {listMode ? (
        <SurfaceList
          nodes={nodes}
          edges={edges}
          template={template}
          onOpen={onOpen}
          onRemove={canRemove ? (id) => remove(new Set([id])) : undefined}
          onConnect={canConnect ? link : undefined}
          onEditEdge={canEdit && onEditEdge ? editEdge : undefined}
          onRemoveEdge={canRemove ? (id) => remove(EMPTY, new Set([id])) : undefined}
        />
      ) : (
        <div
          ref={stage}
          role="application"
          aria-label={t.region}
          tabIndex={0}
          className={`absolute inset-0 cursor-grab touch-none overflow-clip ${
            dropping ? "ring-wiki-accent ring-2 ring-inset" : ""
          }`}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
          onFocus={focused}
          onDragOver={dragOver}
          onDragLeave={dragLeave}
          onDrop={drop}
        >
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}
          >
            <EdgeLayer
              edges={edges}
              rects={rects}
              titles={titles}
              template={template}
              selected={edge?.id ?? null}
              readOnly={readOnly}
              ghost={ghost}
              onSelect={selectEdge}
            />
            {nodes.map((node) => (
              <SurfaceNodeShell
                key={node.id}
                node={node}
                x={rects.get(node.id)!.x}
                y={rects.get(node.id)!.y}
                selected={selected.has(node.id)}
                connecting={connect?.from === node.id}
                readOnly={readOnly}
                linkable={canConnect}
                renderNode={renderNode}
                measure={measure}
              />
            ))}
            {marquee ? (
              <div
                className="border-wiki-accent bg-wiki-selected/40 pointer-events-none absolute border"
                style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
              />
            ) : null}
          </div>
          {nodes.length === 0 ? (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              <p className="font-semibold">{t.empty}</p>
              <p className="text-wiki-muted text-sm">{canEdit ? t.emptyHint : t.emptyReadOnly}</p>
            </div>
          ) : null}
        </div>
      )}

      <p
        role="status"
        className={
          connect
            ? "border-wiki-accent bg-wiki-panel pointer-events-none absolute top-2 left-1/2 w-max max-w-[90%] -translate-x-1/2 rounded border px-3 py-1 text-sm"
            : "sr-only"
        }
      >
        {connect ? (connect.from ? t.connectSecond : t.connectFirst) : message}
      </p>

      <div className="absolute right-2 bottom-2 left-2 flex flex-col items-start gap-2">
        {canEdit && !listMode && (edge || selected.size > 0) && !connect ? (
          <div className="border-wiki-border bg-wiki-panel flex max-w-full flex-wrap items-center gap-2 rounded border p-1">
            {edge ? (
              <EdgeForm
                key={edge.id}
                edge={edge}
                template={template}
                onChange={onEditEdge ? (changes) => editEdge(edge.id, changes) : undefined}
                onDelete={canRemove ? () => remove(EMPTY, new Set([edge.id])) : undefined}
              />
            ) : (
              <>
                <span className="px-1 text-sm">{t.selected(selected.size)}</span>
                {selected.size === 1 && onOpen ? (
                  <SurfaceButton
                    icon={ArrowSquareOutIcon}
                    label={t.open}
                    text={t.open}
                    onClick={() => onOpen([...selected][0]!)}
                  />
                ) : null}
                {selected.size === 1 && canConnect ? (
                  <SurfaceButton
                    icon={PathIcon}
                    label={t.connectThis}
                    onClick={() => setConnect({ from: [...selected][0]! })}
                  />
                ) : null}
                {canRemove ? (
                  <SurfaceButton
                    icon={TrashIcon}
                    label={t.remove}
                    onClick={() => remove(selected)}
                  />
                ) : null}
              </>
            )}
            <SurfaceButton icon={XIcon} label={t.closeSelection} onClick={clear} />
          </div>
        ) : null}

        <div className="pointer-events-none flex w-full flex-wrap items-center gap-1 *:pointer-events-auto">
          {canEdit ? toolbar : null}
          {canConnect && !listMode ? (
            <SurfaceButton
              icon={PathIcon}
              label={t.connect}
              pressed={!!connect}
              onClick={() => (connect ? setConnect(null) : (clear(), setConnect({ from: null })))}
            />
          ) : null}
          {canConnect && template ? (
            <select
              aria-label={t.relation}
              className={FIELD_CLASS}
              value={relation?.id}
              // Las opciones salen de la plantilla
              onChange={(e) => setRelation(e.target.value as RelationId)}
            >
              {relationsOf(template).map((r) => (
                <option key={r.id} value={r.id}>
                  {t.relations[r.id]}
                </option>
              ))}
            </select>
          ) : null}
          {canEdit && !listMode ? (
            <SurfaceButton
              icon={CursorIcon}
              label={t.multi}
              pressed={multi}
              onClick={() => setMulti(!multi)}
            />
          ) : null}
          {canEdit && template && onMove ? (
            <SurfaceButton icon={SparkleIcon} label={t.tidy} onClick={tidy} />
          ) : null}
          {canEdit ? (
            <>
              <SurfaceButton
                icon={ArrowUUpLeftIcon}
                label={t.undo}
                disabled={!history.past.length}
                onClick={() => step(undo)}
              />
              <SurfaceButton
                icon={ArrowUUpRightIcon}
                label={t.redo}
                disabled={!history.future.length}
                onClick={() => step(redo)}
              />
            </>
          ) : null}
          <span className="pointer-events-none! flex-1" />
          {!listMode ? (
            <>
              <SurfaceButton
                icon={MinusIcon}
                label={t.zoomOut}
                onClick={() => zoomButton(1 / 1.3)}
              />
              <SurfaceButton icon={PlusIcon} label={t.zoomIn} onClick={() => zoomButton(1.3)} />
              <SurfaceButton icon={CornersOutIcon} label={t.fit} onClick={() => setView(null)} />
            </>
          ) : null}
          <SurfaceButton
            icon={listMode ? GraphIcon : ListIcon}
            label={listMode ? t.mapView : t.listView}
            onClick={() => {
              cancelGesture();
              pointers.current.clear();
              setConnect(null);
              setListMode(!listMode);
            }}
          />
        </div>
      </div>
    </div>
  );
}
