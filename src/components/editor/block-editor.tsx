"use client";

import type { Editor, JSONContent } from "@tiptap/core";
import { generateKeyBetween } from "fractional-indexing";
import { Check, CloudOff, Loader2, Redo2, Undo2 } from "lucide-react";
import { type DragEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { type CatalogItem, filterCatalog } from "@/lib/blocks/catalog";
import { changedBlockIds, diffOps, HISTORY_LIMIT, type SnapshotBlock } from "@/lib/blocks/history";
import { queueOp } from "@/lib/blocks/op-queue";
import { docOf, plainText } from "@/lib/blocks/rich-text";
import type { BlockOp, BlockType } from "@/lib/blocks/schema";
import {
  blockRowSpacing,
  isTextBlock,
  listNumbers,
  textBlockClass,
  typeAfterEnter,
} from "@/lib/blocks/text-blocks";
import { applyBlockOps } from "@/server/actions/blocks";
import type { BlockNode } from "@/server/queries/blocks";
import { BlockMenu } from "./block-menu";
import type { BlockKeyHandlers } from "./block-keys";
import { SlashMenu } from "./slash-menu";
import { TextBlock } from "./text-block";

type EditorBlock = SnapshotBlock;
type SaveStatus = "saved" | "pending" | "saving" | "error";
type FocusTarget = { id: string; where: "start" | "end" | number };
type Slash = { blockId: string; query: string; selected: number };
type DropTarget = { id: string; side: "before" | "after" };

const SAVE_DELAY_MS = 1000; // autoguardado ~1 s después de dejar de escribir (ED-13)
const TYPING_BURST_MS = 1000; // escribir seguido en un bloque = un solo paso de deshacer
const SAME_GESTURE_MS = 50; // cambios encadenados de una misma acción (Enter, "/"…) = un paso

const toEditorBlock = (block: BlockNode): EditorBlock => ({
  id: block.id,
  type: block.type,
  content: block.content,
  position: block.position,
});

// El lienzo de una página para el GM (F2.2–F2.3): bloques de texto, teclas entre bloques,
// menú "/", menú ⋮⋮, arrastrar, deshacer/rehacer y autoguardado.
// Cada cambio se convierte en una operación (ADR-003); la cola las junta y las manda en tandas.
export function BlockEditor({
  pageId,
  initialBlocks,
}: {
  pageId: string;
  initialBlocks: BlockNode[];
}) {
  const [blocks, setBlocks] = useState<EditorBlock[]>(() =>
    initialBlocks.length > 0
      ? initialBlocks.map(toEditorBlock)
      : [
          {
            id: crypto.randomUUID(),
            type: "paragraph",
            content: {},
            position: generateKeyBetween(null, null),
          },
        ],
  );
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<Record<string, number>>({});
  const [slash, setSlash] = useState<Slash | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<DropTarget | null>(null);
  const [historySize, setHistorySize] = useState({ past: 0, future: 0 });

  // Copias siempre al día (varios cambios pueden llegar en el mismo instante y cada uno
  // debe partir del anterior; los manejadores de teclas leen de aquí)
  const blocksRef = useRef(blocks);
  const slashRef = useRef(slash);
  const commit = useCallback((next: EditorBlock[]) => {
    blocksRef.current = next;
    setBlocks(next);
  }, []);
  const commitSlash = useCallback((next: Slash | null) => {
    slashRef.current = next;
    setSlash(next);
  }, []);

  const persisted = useRef(new Set(initialBlocks.map((block) => block.id)));
  const editors = useRef(new Map<string, Editor>());
  const pendingFocus = useRef<FocusTarget | null>(null);
  const queue = useRef<BlockOp[]>([]);
  const saving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // El guardado se reprograma a sí mismo: la ref apunta siempre a la última versión
  const flushRef = useRef<() => Promise<void>>(async () => {});

  // ── Guardado ──────────────────────────────────────────────────────
  const flush = useCallback(async () => {
    if (saving.current || queue.current.length === 0) return;
    const ops = queue.current;
    queue.current = [];
    saving.current = true;
    setStatus("saving");
    const result = await applyBlockOps(pageId, ops);
    saving.current = false;
    if (result.error) {
      // Lo que falló vuelve a la cola, delante de lo que se escribió mientras tanto
      queue.current = queue.current.reduce<BlockOp[]>((acc, op) => queueOp(acc, op), ops);
      setSaveError(result.error);
      setStatus("error");
      return;
    }
    setSaveError(null);
    if (queue.current.length > 0) {
      setStatus("pending");
      timer.current = setTimeout(() => void flushRef.current(), SAVE_DELAY_MS);
    } else {
      setStatus("saved");
    }
  }, [pageId]);
  useLayoutEffect(() => {
    flushRef.current = flush;
  });

  const push = useCallback(
    (op: BlockOp) => {
      queue.current = queueOp(queue.current, op);
      setStatus((current) => (current === "error" ? current : "pending"));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush],
  );

  // Avisa antes de cerrar la pestaña con cambios sin guardar
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (queue.current.length > 0 || saving.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // ── Historial (ED-11) ─────────────────────────────────────────────
  const past = useRef<EditorBlock[][]>([]);
  const future = useRef<EditorBlock[][]>([]);
  const lastRecord = useRef({ at: 0, kind: "", id: "" });

  /** Guarda una foto ANTES de un cambio. Escribir seguido en un bloque cuenta como un solo paso. */
  const record = useCallback((kind: "text" | "structure", id = "") => {
    const now = Date.now();
    const last = lastRecord.current;
    const sameGesture = now - last.at < SAME_GESTURE_MS;
    const sameTyping =
      kind === "text" && last.kind === "text" && last.id === id && now - last.at < TYPING_BURST_MS;
    lastRecord.current = { at: now, kind, id };
    if (sameGesture || sameTyping) return;
    past.current = [...past.current, blocksRef.current].slice(-HISTORY_LIMIT);
    future.current = [];
    setHistorySize({ past: past.current.length, future: 0 });
  }, []);

  const focus = useCallback((target: FocusTarget) => {
    const editor = editors.current.get(target.id);
    if (editor) editor.commands.focus(target.where);
    else pendingFocus.current = target; // se enfoca en cuanto su editor esté listo
  }, []);

  /** Lleva la página a una foto: manda las operaciones que faltan y refresca los editores. */
  const applySnapshot = useCallback(
    (target: EditorBlock[]) => {
      const current = blocksRef.current;
      for (const op of diffOps(current, target)) push(op);
      const changed = changedBlockIds(current, target);
      const targetIds = new Set(target.map((block) => block.id));
      for (const block of current) if (!targetIds.has(block.id)) persisted.current.delete(block.id);
      for (const id of targetIds) persisted.current.add(id);
      commit(target);
      commitSlash(null);
      setRevisions((revs) => {
        const next = { ...revs };
        for (const id of changed) next[id] = (next[id] ?? 0) + 1;
        return next;
      });
      lastRecord.current = { at: 0, kind: "", id: "" };
      const touched =
        changed[0] ?? target.find((block) => !current.some((b) => b.id === block.id))?.id;
      if (touched) focus({ id: touched, where: "end" });
    },
    [commit, commitSlash, focus, push],
  );

  const undo = useCallback(() => {
    const target = past.current.at(-1);
    if (!target) return false;
    past.current = past.current.slice(0, -1);
    future.current = [...future.current, blocksRef.current];
    setHistorySize({ past: past.current.length, future: future.current.length });
    applySnapshot(target);
    return true;
  }, [applySnapshot]);

  const redo = useCallback(() => {
    const target = future.current.at(-1);
    if (!target) return false;
    future.current = future.current.slice(0, -1);
    past.current = [...past.current, blocksRef.current];
    setHistorySize({ past: past.current.length, future: future.current.length });
    applySnapshot(target);
    return true;
  }, [applySnapshot]);

  // Ctrl+Z también cuando el cursor no está en un bloque (p. ej. después de borrar uno)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey)) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable=true]")) return;
      const key = event.key.toLowerCase();
      if ((key === "z" && event.shiftKey) || key === "y") {
        if (redo()) event.preventDefault();
      } else if (key === "z") {
        if (undo()) event.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [redo, undo]);

  // ── Ayudantes ─────────────────────────────────────────────────────
  /** El bloque vacío inicial solo se crea en la base cuando se escribe algo. */
  const ensurePersisted = useCallback(
    (block: EditorBlock) => {
      if (persisted.current.has(block.id)) return;
      persisted.current.add(block.id);
      push({
        op: "insert",
        id: block.id,
        parent_id: null,
        type: block.type as BlockType,
        content: block.content,
        position: block.position,
      });
    },
    [push],
  );

  const onReady = useCallback((id: string, editor: Editor | null) => {
    if (!editor) {
      editors.current.delete(id);
      return;
    }
    editors.current.set(id, editor);
    if (pendingFocus.current?.id === id) {
      editor.commands.focus(pendingFocus.current.where);
      pendingFocus.current = null;
    }
  }, []);

  /** Cambia el tipo y/o parte del contenido de un bloque (el resto del contenido se conserva). */
  const updateBlock = useCallback(
    (id: string, change: { type?: string; content?: Record<string, unknown> }) => {
      const block = blocksRef.current.find((item) => item.id === id);
      if (!block) return;
      const next: EditorBlock = {
        ...block,
        type: change.type ?? block.type,
        content: change.content ? { ...block.content, ...change.content } : block.content,
      };
      commit(blocksRef.current.map((item) => (item.id === id ? next : item)));
      if (!persisted.current.has(id)) {
        ensurePersisted(next);
        return;
      }
      push({
        op: "update",
        id,
        ...(change.type ? { type: change.type as BlockType } : {}),
        ...(change.content ? { content: next.content } : {}),
      });
    },
    [commit, ensurePersisted, push],
  );

  /** Crea un bloque nuevo debajo de `afterId` y pone el cursor en él. */
  const insertAfter = useCallback(
    (afterId: string, type: BlockType, content: Record<string, unknown>) => {
      const list = blocksRef.current;
      const index = list.findIndex((item) => item.id === afterId);
      const position = generateKeyBetween(
        list[index]?.position ?? null,
        list[index + 1]?.position ?? null,
      );
      const block: EditorBlock = { id: crypto.randomUUID(), type, content, position };
      commit([...list.slice(0, index + 1), block, ...list.slice(index + 1)]);
      persisted.current.add(block.id);
      push({ op: "insert", id: block.id, parent_id: null, type, content, position });
      if (isTextBlock(type)) focus({ id: block.id, where: "start" });
      return block.id;
    },
    [commit, focus, push],
  );

  const removeBlock = useCallback(
    (id: string) => {
      commit(blocksRef.current.filter((item) => item.id !== id));
      if (persisted.current.has(id)) push({ op: "delete", id });
      persisted.current.delete(id);
    },
    [commit, push],
  );

  /** Pone un bloque en otro lugar de la lista (arrastrar o Ctrl+Shift+↑/↓). */
  const moveBlock = useCallback(
    (id: string, targetId: string, side: "before" | "after") => {
      if (id === targetId) return false;
      const rest = blocksRef.current.filter((item) => item.id !== id);
      const moving = blocksRef.current.find((item) => item.id === id);
      const at = rest.findIndex((item) => item.id === targetId);
      if (!moving || at < 0) return false;
      const insertAt = side === "before" ? at : at + 1;
      let position: string;
      try {
        position = generateKeyBetween(
          rest[insertAt - 1]?.position ?? null,
          rest[insertAt]?.position ?? null,
        );
      } catch {
        return false; // posiciones desordenadas (no debería pasar con bloques del editor)
      }
      record("structure");
      const moved = { ...moving, position };
      commit([...rest.slice(0, insertAt), moved, ...rest.slice(insertAt)]);
      if (persisted.current.has(id)) push({ op: "move", id, parent_id: null, position });
      else ensurePersisted(moved);
      return true;
    },
    [commit, ensurePersisted, push, record],
  );

  // ── Menú "/" (ED-04) ──────────────────────────────────────────────
  const slashItems = slash ? filterCatalog(slash.query) : [];

  const pickFromSlash = useCallback(
    (blockId: string, item: CatalogItem) => {
      record("structure");
      commitSlash(null);
      editors.current.get(blockId)?.commands.clearContent(true); // quita el "/texto"
      if (item.type === "divider") {
        updateBlock(blockId, { type: "divider" });
        insertAfter(blockId, "paragraph", {});
      } else {
        updateBlock(blockId, { type: item.type });
        focus({ id: blockId, where: "start" });
      }
    },
    [commitSlash, focus, insertAfter, record, updateBlock],
  );

  const onTextChange = (id: string, doc: JSONContent) => {
    record("text", id);
    updateBlock(id, { content: { rich: doc } });
    const match = /^\/([\p{L}\p{N}]*)$/u.exec(plainText(doc));
    const current = slashRef.current;
    if (match) {
      const query = match[1] ?? "";
      commitSlash({
        blockId: id,
        query,
        selected: current?.query === query ? current.selected : 0,
      });
    } else if (current?.blockId === id) {
      commitSlash(null);
    }
  };

  // ── Teclas entre bloques ──────────────────────────────────────────
  const handlersFor = (id: string): BlockKeyHandlers => ({
    menuKey: (key) => {
      const open = slashRef.current;
      if (!open || open.blockId !== id) return false;
      const items = filterCatalog(open.query);
      if (key === "escape") commitSlash(null);
      else if (key === "up" || key === "down") {
        const step = key === "up" ? -1 : 1;
        const count = Math.max(items.length, 1);
        commitSlash({ ...open, selected: (open.selected + step + count) % count });
      } else {
        const item = items[open.selected];
        if (!item) return false;
        pickFromSlash(id, item);
      }
      return true;
    },
    enter: (editor) => {
      const block = blocksRef.current.find((item) => item.id === id);
      if (!block) return false;
      record("structure");
      if (!editor.state.selection.empty) editor.commands.deleteSelection();
      // En una lista vacía, Enter sale de la lista (como en Notion)
      const isList = typeAfterEnter(block.type) !== "paragraph";
      if (isList && plainText(editor.getJSON()) === "") {
        updateBlock(id, { type: "paragraph" });
        return true;
      }
      const { doc, selection } = editor.state;
      const end = doc.content.size - 1; // final del texto del párrafo
      const after = doc.cut(selection.from, doc.content.size).toJSON() as JSONContent;
      if (selection.from < end) editor.commands.deleteRange({ from: selection.from, to: end });
      insertAfter(id, typeAfterEnter(block.type), { rich: after });
      return true;
    },
    backspaceAtStart: (editor) => {
      const list = blocksRef.current;
      const index = list.findIndex((item) => item.id === id);
      const block = list[index];
      if (!block) return false;
      // Primero quita el formato (título, lista, cita…) y deja un párrafo
      if (block.type !== "paragraph") {
        record("structure");
        updateBlock(id, { type: "paragraph" });
        return true;
      }
      const previous = list[index - 1];
      if (!previous) return true;
      // Un separador justo encima: se borra el separador
      if (!isTextBlock(previous.type)) {
        record("structure");
        removeBlock(previous.id);
        return true;
      }
      const previousEditor = editors.current.get(previous.id);
      if (!previousEditor) return true;
      // Une este bloque al final del de arriba
      record("structure");
      const joinAt = previousEditor.state.doc.content.size - 1;
      const inline = editor.getJSON().content?.[0]?.content ?? [];
      if (inline.length > 0) previousEditor.commands.insertContentAt(joinAt, inline);
      removeBlock(id);
      focus({ id: previous.id, where: joinAt });
      return true;
    },
    arrowUp: () => {
      const list = blocksRef.current;
      const previous = list
        .slice(
          0,
          list.findIndex((item) => item.id === id),
        )
        .findLast((item) => isTextBlock(item.type));
      if (!previous) return false;
      focus({ id: previous.id, where: "end" });
      return true;
    },
    arrowDown: () => {
      const list = blocksRef.current;
      const next = list
        .slice(list.findIndex((item) => item.id === id) + 1)
        .find((item) => isTextBlock(item.type));
      if (!next) return false;
      focus({ id: next.id, where: "start" });
      return true;
    },
    shortcut: (type) => {
      record("structure");
      updateBlock(id, { type });
    },
    undo,
    redo,
    moveUp: () => {
      const list = blocksRef.current;
      const previous = list[list.findIndex((item) => item.id === id) - 1];
      if (previous) moveBlock(id, previous.id, "before");
      return true;
    },
    moveDown: () => {
      const list = blocksRef.current;
      const next = list[list.findIndex((item) => item.id === id) + 1];
      if (next) moveBlock(id, next.id, "after");
      return true;
    },
  });

  // ── Menú ⋮⋮ y arrastrar (ED-14, ED-02) ────────────────────────────
  const turnInto = (id: string, type: BlockType) => {
    setMenuFor(null);
    record("structure");
    updateBlock(id, { type });
    focus({ id, where: "end" });
  };
  const duplicate = (id: string) => {
    setMenuFor(null);
    const block = blocksRef.current.find((item) => item.id === id);
    if (!block) return;
    record("structure");
    insertAfter(id, block.type as BlockType, block.content);
  };
  const deleteFromMenu = (id: string) => {
    setMenuFor(null);
    record("structure");
    removeBlock(id);
  };

  const onDragOverRow = (event: DragEvent<HTMLDivElement>, id: string) => {
    if (!dragId) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const side = event.clientY - rect.top < rect.height / 2 ? "before" : "after";
    if (drop?.id !== id || drop.side !== side) setDrop({ id, side });
  };
  const onDropRow = (event: DragEvent<HTMLDivElement>, id: string) => {
    event.preventDefault();
    if (dragId && drop?.id === id) moveBlock(dragId, id, drop.side);
    setDragId(null);
    setDrop(null);
  };

  // Clic debajo del último bloque: escribir al final
  const writeAtEnd = () => {
    const last = blocksRef.current.at(-1);
    if (last && isTextBlock(last.type) && plainText(docOf(last.content)) === "") {
      focus({ id: last.id, where: "end" });
    } else if (last) {
      record("structure");
      insertAfter(last.id, "paragraph", {});
    }
  };

  const numbers = listNumbers(blocks.map((block) => block.type));

  return (
    <div className="flex flex-col">
      <div className="mb-2 flex h-6 items-center justify-end gap-3">
        <SaveIndicator status={status} error={saveError} onRetry={() => void flush()} />
        <div className="flex gap-1">
          <IconButton label={es.blocks.undo} disabled={historySize.past === 0} onClick={undo}>
            <Undo2 size={14} />
          </IconButton>
          <IconButton label={es.blocks.redo} disabled={historySize.future === 0} onClick={redo}>
            <Redo2 size={14} />
          </IconButton>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        {blocks.map((block, index) => (
          <div
            key={block.id}
            onDragOver={(event) => onDragOverRow(event, block.id)}
            onDrop={(event) => onDropRow(event, block.id)}
            className={`group relative flex items-start gap-2 md:-ml-7 ${blockRowSpacing[block.type] ?? ""} ${dragId === block.id ? "opacity-40" : ""} ${
              drop?.id === block.id
                ? drop.side === "before"
                  ? "shadow-[inset_0_2px_0_var(--wiki-accent)]"
                  : "shadow-[inset_0_-2px_0_var(--wiki-accent)]"
                : ""
            }`}
          >
            <BlockMenu
              type={block.type}
              open={menuFor === block.id}
              onToggle={() => setMenuFor((current) => (current === block.id ? null : block.id))}
              onTurnInto={(type) => turnInto(block.id, type)}
              onDuplicate={() => duplicate(block.id)}
              onDelete={() => deleteFromMenu(block.id)}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", block.id);
                setMenuFor(null);
                setDragId(block.id);
              }}
              onDragEnd={() => {
                setDragId(null);
                setDrop(null);
              }}
            />
            <ListMarker
              type={block.type}
              number={numbers[index] ?? null}
              checked={block.content.checked === true}
              onToggle={() => {
                record("structure");
                updateBlock(block.id, { content: { checked: block.content.checked !== true } });
              }}
            />
            <div
              className={`relative min-w-0 flex-1 ${textBlockClass[block.type] ?? ""} ${
                block.type === "todo_item" && block.content.checked === true
                  ? "text-wiki-muted line-through"
                  : ""
              }`}
            >
              {isTextBlock(block.type) ? (
                <TextBlock
                  id={block.id}
                  content={block.content}
                  revision={revisions[block.id] ?? 0}
                  placeholder={es.blocks.placeholder}
                  handlers={handlersFor(block.id)}
                  onChange={(doc) => onTextChange(block.id, doc)}
                  onReady={onReady}
                />
              ) : block.type === "divider" ? (
                <hr className="border-wiki-border my-3" />
              ) : (
                <p className="border-wiki-border text-wiki-muted rounded-wiki border border-dashed p-2 text-xs">
                  {es.blocks.soon(block.type)}
                </p>
              )}
              {slash?.blockId === block.id && (
                <SlashMenu
                  items={slashItems}
                  selected={slash.selected}
                  onPick={(item) => pickFromSlash(block.id, item)}
                />
              )}
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        aria-label={es.blocks.writeAtEnd}
        onClick={writeAtEnd}
        className="min-h-16 w-full cursor-text"
      />
    </div>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-panel rounded-wiki flex h-6 w-6 items-center justify-center disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function ListMarker({
  type,
  number,
  checked,
  onToggle,
}: {
  type: string;
  number: number | null;
  checked: boolean;
  onToggle: () => void;
}) {
  if (type === "bulleted_item")
    return <span className="text-wiki-accent w-5 text-center select-none">•</span>;
  if (type === "numbered_item")
    return <span className="text-wiki-muted w-5 text-right select-none">{number}.</span>;
  if (type === "todo_item") {
    return (
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        aria-label={es.blocks.todoToggle}
        className="accent-wiki-accent mt-1.5 w-5"
      />
    );
  }
  return null;
}

function SaveIndicator({
  status,
  error,
  onRetry,
}: {
  status: SaveStatus;
  error: string | null;
  onRetry: () => void;
}) {
  return (
    <p aria-live="polite" className="text-wiki-muted flex items-center gap-1 text-xs">
      {status === "saving" && (
        <>
          <Loader2 size={12} className="animate-spin" /> {es.blocks.saving}
        </>
      )}
      {status === "pending" && es.blocks.pending}
      {status === "saved" && (
        <>
          <Check size={12} /> {es.blocks.saved}
        </>
      )}
      {status === "error" && (
        <span className="text-wiki-danger flex items-center gap-1">
          <CloudOff size={12} /> {error ?? es.blocks.saveFailed}
          <button type="button" onClick={onRetry} className="underline">
            {es.blocks.retry}
          </button>
        </span>
      )}
    </p>
  );
}
