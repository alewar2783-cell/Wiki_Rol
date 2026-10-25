"use client";

import type { Editor, JSONContent } from "@tiptap/core";
import { generateKeyBetween } from "fractional-indexing";
import { Check, CloudOff, Loader2 } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { queueOp } from "@/lib/blocks/op-queue";
import { docOf, plainText } from "@/lib/blocks/rich-text";
import type { BlockOp, BlockType } from "@/lib/blocks/schema";
import { isTextBlock, listNumbers, textBlockClass, typeAfterEnter } from "@/lib/blocks/text-blocks";
import { applyBlockOps } from "@/server/actions/blocks";
import type { BlockNode } from "@/server/queries/blocks";
import type { BlockKeyHandlers } from "./block-keys";
import { TextBlock } from "./text-block";

type EditorBlock = { id: string; type: string; content: Record<string, unknown>; position: string };
type SaveStatus = "saved" | "pending" | "saving" | "error";
type FocusTarget = { id: string; where: "start" | "end" | number };

const SAVE_DELAY_MS = 1000; // autoguardado ~1 s después de dejar de escribir (ED-13)

const toEditorBlock = (block: BlockNode): EditorBlock => ({
  id: block.id,
  type: block.type,
  content: block.content,
  position: block.position,
});

// El lienzo de una página para el GM (F2.2): bloques de texto, teclas entre bloques y autoguardado.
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

  // Copia siempre al día de la lista: varios cambios pueden llegar en el mismo instante
  // (p. ej. "### " cambia el tipo y el texto a la vez) y cada uno debe partir del anterior.
  const blocksRef = useRef(blocks);
  const commit = useCallback((next: EditorBlock[]) => {
    blocksRef.current = next;
    setBlocks(next);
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

  const focus = useCallback((target: FocusTarget) => {
    const editor = editors.current.get(target.id);
    if (editor) editor.commands.focus(target.where);
    else pendingFocus.current = target; // se enfoca en cuanto su editor esté listo
  }, []);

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
      focus({ id: block.id, where: "start" });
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

  // ── Teclas entre bloques ──────────────────────────────────────────
  const handlersFor = (id: string): BlockKeyHandlers => ({
    enter: (editor) => {
      const block = blocksRef.current.find((item) => item.id === id);
      if (!block) return false;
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
        updateBlock(id, { type: "paragraph" });
        return true;
      }
      const previous = list[index - 1];
      const previousEditor =
        previous && isTextBlock(previous.type) ? editors.current.get(previous.id) : undefined;
      if (!previous || !previousEditor) return true;
      // Une este bloque al final del de arriba
      const joinAt = previousEditor.state.doc.content.size - 1;
      const inline = editor.getJSON().content?.[0]?.content ?? [];
      if (inline.length > 0) previousEditor.commands.insertContentAt(joinAt, inline);
      removeBlock(id);
      focus({ id: previous.id, where: joinAt });
      return true;
    },
    arrowUp: () => {
      const list = blocksRef.current;
      const previous = list[list.findIndex((item) => item.id === id) - 1];
      if (!previous || !isTextBlock(previous.type)) return false;
      focus({ id: previous.id, where: "end" });
      return true;
    },
    arrowDown: () => {
      const list = blocksRef.current;
      const next = list[list.findIndex((item) => item.id === id) + 1];
      if (!next || !isTextBlock(next.type)) return false;
      focus({ id: next.id, where: "start" });
      return true;
    },
    shortcut: (type) => updateBlock(id, { type }),
  });

  // Clic debajo del último bloque: escribir al final
  const writeAtEnd = () => {
    const last = blocksRef.current.at(-1);
    if (last && isTextBlock(last.type) && plainText(docOf(last.content)) === "") {
      focus({ id: last.id, where: "end" });
    } else if (last) {
      insertAfter(last.id, "paragraph", {});
    }
  };

  const numbers = listNumbers(blocks.map((block) => block.type));

  return (
    <div className="flex flex-col">
      <SaveIndicator status={status} error={saveError} onRetry={() => void flush()} />
      <div className="flex flex-col gap-1">
        {blocks.map((block, index) => (
          <div key={block.id} className="flex items-start gap-2">
            <ListMarker
              type={block.type}
              number={numbers[index] ?? null}
              checked={block.content.checked === true}
              onToggle={() =>
                updateBlock(block.id, { content: { checked: block.content.checked !== true } })
              }
            />
            <div
              className={`min-w-0 flex-1 ${textBlockClass[block.type] ?? ""} ${
                block.type === "todo_item" && block.content.checked === true
                  ? "text-wiki-muted line-through"
                  : ""
              }`}
            >
              {isTextBlock(block.type) ? (
                <TextBlock
                  id={block.id}
                  content={block.content}
                  placeholder={es.blocks.placeholder}
                  handlers={handlersFor(block.id)}
                  onChange={(doc) => updateBlock(block.id, { content: { rich: doc } })}
                  onReady={onReady}
                />
              ) : (
                <p className="border-wiki-border text-wiki-muted rounded-wiki border border-dashed p-2 text-xs">
                  {es.blocks.soon(block.type)}
                </p>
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
    <p
      aria-live="polite"
      className="text-wiki-muted mb-2 flex h-5 items-center justify-end gap-1 text-xs"
    >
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
