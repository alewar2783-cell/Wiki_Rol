"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWorkspace } from "@/components/panels/workspace";
import { es } from "@/i18n/es";
import {
  cardHref,
  colorToData,
  directionToData,
  listPlaceable,
  templateToSurface,
  toPlaceable,
  type BoardSurfaceEdge,
  type BoardSurfaceNode,
} from "@/lib/boards/surface";
import type { BoardSummary } from "@/lib/boards/types";
import { fold } from "@/lib/panels/sort";
import { newId } from "@/lib/surface/card";
import type { EdgeChanges, NodeMove } from "@/lib/surface/types";
import {
  connect,
  editNode,
  moveNodes,
  place,
  removeEdge,
  removeNodes,
  updateEdge,
} from "@/server/actions/boards";
import { SurfaceView } from "@/components/surface/surface-view";

type Props = {
  worldSlug: string;
  board: BoardSummary;
  initialNodes: BoardSurfaceNode[];
  initialEdges: BoardSurfaceEdge[];
  canEdit: boolean;
};

const t = es.boards.screen;

/**
 * Un tablero (lienzo o árbol) con datos reales. Todo se aplica al instante en pantalla y después se
 * manda al servidor; si el servidor lo rechaza, se vuelve a lo anterior y se avisa.
 */
export function BoardScreen({ worldSlug, board, initialNodes, initialEdges, canEdit }: Props) {
  const { cards, card: cardAt, needMenu } = useWorkspace();
  // Para nombrar y agregar páginas hace falta el menú entero, también en el celular
  useEffect(needMenu, [needMenu]);
  const router = useRouter();
  const [nodes, setNodes] = useState(initialNodes);
  const [edges, setEdges] = useState(initialEdges);
  const [failed, setFailed] = useState(false);
  const [rejected, setRejected] = useState(false);
  // Lo último que confirmó el servidor, para volver atrás si algo falla
  const confirmed = useRef({ nodes: initialNodes, edges: initialEdges });
  const pending = useRef(0);
  const live = useRef({ nodes, edges });
  useEffect(() => {
    live.current = { nodes, edges };
  }, [nodes, edges]);
  const [query, setQuery] = useState("");
  const [picking, setPicking] = useState(false);

  // Datos nuevos del servidor (después de un refresh): se aceptan si no hay nada en vuelo
  useEffect(() => {
    if (pending.current > 0) return;
    confirmed.current = { nodes: initialNodes, edges: initialEdges };
    setNodes(initialNodes);
    setEdges(initialEdges);
  }, [initialNodes, initialEdges]);

  /** Corre una escritura; si falla, vuelve a lo último confirmado. */
  const write = useCallback(async (run: () => Promise<{ ok: boolean }>) => {
    pending.current += 1;
    let ok = false;
    try {
      ok = (await run()).ok;
    } catch {
      ok = false;
    }
    pending.current -= 1;
    if (ok) {
      confirmed.current = live.current;
      setFailed(false);
    } else {
      setNodes(confirmed.current.nodes);
      setEdges(confirmed.current.edges);
      setFailed(true);
    }
  }, []);

  const slug = worldSlug;
  const boardId = board.id;
  const tree = board.kind === "tree";

  const onMove = useCallback(
    (moves: NodeMove[]) => {
      const by = new Map(moves.map((m) => [m.id, m]));
      setNodes((l) =>
        l.map((n) => (by.has(n.id) ? { ...n, x: by.get(n.id)!.x, y: by.get(n.id)!.y } : n)),
      );
      void write(() => moveNodes(slug, boardId, moves));
    },
    [slug, boardId, write],
  );

  const onConnect = useCallback(
    (edge: BoardSurfaceEdge) => {
      setEdges((l) => [...l, edge]);
      void write(() =>
        connect(slug, boardId, {
          id: edge.id,
          from: edge.from,
          to: edge.to,
          label: edge.label ?? "",
          color: colorToData(edge.color),
          type: tree ? (edge.type ?? null) : null,
          ...directionToData(edge.direction),
        }),
      );
    },
    [slug, boardId, tree, write],
  );

  const onRemove = useCallback(
    ({ nodeIds, edgeIds }: { nodeIds: string[]; edgeIds: string[] }) => {
      setNodes((l) => l.filter((n) => !nodeIds.includes(n.id)));
      setEdges((l) => l.filter((e) => !edgeIds.includes(e.id)));
      // Quitar un nodo se lleva sus conexiones; las sueltas se quitan una a una
      const loose = edges.filter(
        (e) => edgeIds.includes(e.id) && !nodeIds.includes(e.from) && !nodeIds.includes(e.to),
      );
      void write(async () => {
        if (nodeIds.length) {
          const r = await removeNodes(slug, nodeIds);
          if (!r.ok) return r;
        }
        for (const e of loose) {
          const r = await removeEdge(slug, e.id);
          if (!r.ok) return r;
        }
        return { ok: true };
      });
    },
    [slug, edges, write],
  );

  const onRestore = useCallback(
    (back: { nodes: BoardSurfaceNode[]; edges: BoardSurfaceEdge[] }) => {
      setNodes((l) => [...l, ...back.nodes]);
      setEdges((l) => [...l, ...back.edges]);
      void write(async () => {
        for (const n of back.nodes) {
          const placed = n.card
            ? { type: n.card.type, id: n.card.id }
            : { type: "note" as const, text: n.note ?? "" };
          const r = await place(
            slug,
            { type: "board", boardId, x: n.x, y: n.y, id: n.id },
            placed,
            n.manage
              ? { visibility: n.manage.visibility, visibleTo: n.manage.visibleTo }
              : undefined,
          );
          if (!r.ok) return r;
        }
        for (const e of back.edges) {
          const r = await connect(slug, boardId, {
            id: e.id,
            from: e.from,
            to: e.to,
            label: e.label ?? "",
            color: colorToData(e.color),
            type: tree ? (e.type ?? null) : null,
            ...directionToData(e.direction),
            visibility: e.manage
              ? { visibility: e.manage.visibility, visibleTo: e.manage.visibleTo }
              : undefined,
          });
          if (!r.ok) return r;
        }
        return { ok: true };
      });
    },
    [slug, boardId, tree, write],
  );

  const onEditEdge = useCallback(
    (id: string, changes: EdgeChanges) => {
      const before = live.current.edges.find((e) => e.id === id);
      if (!before) return;
      setEdges((l) => l.map((e) => (e.id === id ? { ...e, ...changes } : e)));
      const swap =
        (changes.from !== undefined && changes.from !== before.from) ||
        (changes.to !== undefined && changes.to !== before.to);
      const dir = changes.direction === undefined ? {} : directionToData(changes.direction);
      void write(() =>
        updateEdge(slug, id, {
          ...(changes.label === undefined ? {} : { label: changes.label ?? "" }),
          ...(changes.color === undefined ? {} : { color: colorToData(changes.color) }),
          ...(changes.type === undefined ? {} : { type: changes.type }),
          ...dir,
          ...(swap ? { swap: true } : {}),
        }),
      );
    },
    [slug, write],
  );

  /** Agrega una tarjeta o nota; el servidor devuelve la fila completa con el refresh. */
  const add = useCallback(
    (placed: Parameters<typeof place>[2], at: { x: number; y: number }, title: string) => {
      setRejected(false);
      const id = newId();
      const card = placed.type === "note" ? null : { type: placed.type, id: placed.id, title };
      setNodes((l) => [
        ...l,
        { id, x: at.x, y: at.y, title, card, note: placed.type === "note" ? placed.text : null },
      ]);
      void write(async () => {
        const r = await place(slug, { type: "board", boardId, x: at.x, y: at.y, id }, placed);
        if (r.ok) router.refresh();
        return r;
      });
    },
    [slug, boardId, write, router],
  );

  const onDropCard = useCallback(
    (address: string, at: { x: number; y: number }) => {
      const card = cardAt(address);
      const placed = card && toPlaceable(card, slug);
      setRejected(!placed);
      if (!placed) return;
      // Cada tarjeta va una sola vez por tablero: si ya estaba, se trae hasta el cursor
      const here = live.current.nodes.find((n) => n.card?.id === placed.id);
      if (here) onMove([{ id: here.id, ...at }]);
      else add({ type: placed.type, id: placed.id }, at, placed.title);
    },
    [slug, cardAt, add, onMove],
  );

  const onOpen = useCallback(
    (id: string) => {
      const card = live.current.nodes.find((n) => n.id === id)?.card;
      if (card) router.push(cardHref(slug, card));
    },
    [slug, router],
  );

  const saveNote = useCallback(
    (id: string, text: string) => {
      const clean = text.trim();
      const before = live.current.nodes.find((n) => n.id === id);
      if (!clean || before?.note === clean) return;
      setNodes((l) =>
        l.map((n) => (n.id === id ? { ...n, note: clean, title: clean.split("\n")[0]! } : n)),
      );
      void write(() => editNode(slug, id, { note: clean }));
    },
    [slug, write],
  );

  const renderNode = useCallback(
    (n: BoardSurfaceNode) =>
      n.note !== null ? (
        <div className="border-wiki-border bg-wiki-panel w-44 rounded border p-2">
          {canEdit ? (
            <textarea
              aria-label={t.noteLabel}
              defaultValue={n.note}
              rows={3}
              maxLength={2000}
              onBlur={(e) => saveNote(n.id, e.currentTarget.value)}
              className="text-wiki-text w-full resize-none bg-transparent text-sm outline-none"
            />
          ) : (
            <p className="text-sm whitespace-pre-wrap">{n.note}</p>
          )}
        </div>
      ) : (
        <div className="border-wiki-border bg-wiki-panel w-40 rounded border p-3">
          <p className="truncate text-sm font-medium">{n.title}</p>
          {canEdit && n.manage && n.manage.visibility === "gm" ? (
            <p className="text-wiki-muted text-xs">{t.hidden}</p>
          ) : null}
        </div>
      ),
    [canEdit, saveNote],
  );

  const results = useMemo(() => {
    const q = fold(query.trim());
    if (!q || !canEdit) return [];
    const here = new Set(nodes.map((n) => n.card?.id));
    return listPlaceable(cards, slug)
      .filter((p) => !here.has(p.id) && fold(p.title).includes(q))
      .slice(0, 8);
  }, [cards, slug, canEdit, query, nodes]);

  const stagger = (nodes.length % 8) * 28;
  const toolbar = canEdit ? (
    <>
      <button
        type="button"
        onClick={() => setPicking((v) => !v)}
        aria-expanded={picking}
        className="border-wiki-border min-h-9 rounded border px-2 text-sm"
      >
        {t.addCard}
      </button>
      <button
        type="button"
        onClick={() =>
          add({ type: "note", text: t.newNote }, { x: 40 + stagger, y: 40 + stagger }, t.newNote)
        }
        className="border-wiki-border min-h-9 rounded border px-2 text-sm"
      >
        {t.addNote}
      </button>
    </>
  ) : undefined;

  return (
    <div className="flex flex-col gap-2">
      {failed ? (
        <p role="alert" className="text-wiki-danger text-sm">
          {t.saving}
        </p>
      ) : null}
      {rejected ? (
        <p role="alert" className="text-wiki-danger text-sm">
          {t.notPlaceable}
        </p>
      ) : null}
      {canEdit && picking ? (
        <div className="border-wiki-border bg-wiki-panel flex flex-col gap-2 rounded border p-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchCards}
            aria-label={t.searchCards}
            className="border-wiki-border min-h-9 rounded border bg-transparent px-2 text-sm"
          />
          {query.trim() && results.length === 0 ? (
            <p className="text-wiki-muted text-sm">{t.noCards}</p>
          ) : (
            <ul className="flex flex-col">
              {results.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="hover:bg-wiki-hover flex min-h-9 w-full items-center gap-2 rounded px-2 text-left text-sm"
                    onClick={() => {
                      add(
                        { type: p.type, id: p.id },
                        { x: 40 + stagger, y: 40 + stagger },
                        p.title,
                      );
                      setPicking(false);
                      setQuery("");
                    }}
                  >
                    <span className="min-w-0 flex-1 truncate">{p.title}</span>
                    <span className="text-wiki-muted shrink-0 text-xs">
                      {es.panels.kinds[p.kind]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      <div className="h-[70vh] min-h-96">
        <SurfaceView
          key={boardId}
          nodes={nodes}
          edges={edges}
          template={tree ? templateToSurface(board.template) : undefined}
          readOnly={!canEdit}
          renderNode={renderNode}
          toolbar={toolbar}
          onOpen={onOpen}
          {...(canEdit ? { onMove, onConnect, onRemove, onRestore, onEditEdge, onDropCard } : {})}
        />
      </div>
    </div>
  );
}
