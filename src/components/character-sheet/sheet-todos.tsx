"use client";

import { useId, useOptimistic, useState, useTransition } from "react";
import { CheckSquareIcon } from "@/components/icons/check-square";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { LinkedText } from "@/components/links/linked-text";
import { sheetExtras } from "@/i18n/sheet-extras";
import { groupTodos, MAX_TODO_GROUP, MAX_TODO_TEXT, type SheetTodo } from "@/lib/sheets/todos";
import {
  deleteTodo,
  type ExtrasOutcome,
  saveTodo,
  setTodoDone,
} from "@/server/actions/sheet-extras";
import { FoldCard } from "./fold-card";
import { FoldSection } from "./fold-section";
import { useSheetLayout } from "./use-sheet-layout";

// «Pendientes», arriba del diario: las tareas del personaje, por grupo. Marcar una se ve al instante.

const t = sheetExtras.todos;
const input =
  "border-wiki-border bg-wiki-bg rounded-wiki h-9 min-w-0 border px-2 text-sm pointer-coarse:h-11";
const iconButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki grid size-7 shrink-0 place-items-center pointer-coarse:size-11";

function TodoForm({
  groups,
  todo,
  group = "",
  busy,
  onSave,
  onCancel,
}: {
  groups: string[];
  /** El que se cambia; sin él, es uno nuevo. */
  todo?: SheetTodo;
  /** El grupo que se propone para uno nuevo. */
  group?: string;
  busy: boolean;
  onSave: (group: string, text: string) => void;
  onCancel: () => void;
}) {
  const listId = useId();
  return (
    <form
      aria-label={todo ? t.edit(todo.text) : t.add}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const text = String(data.get("text") ?? "").trim();
        if (text) onSave(String(data.get("group") ?? "").trim(), text);
      }}
      className="flex w-full flex-wrap items-center gap-2"
    >
      <input
        name="text"
        aria-label={t.text}
        placeholder={t.text}
        defaultValue={todo?.text}
        maxLength={MAX_TODO_TEXT}
        required
        autoFocus
        className={`${input} flex-[2_1_220px]`}
      />
      <input
        name="group"
        aria-label={t.group}
        placeholder={t.group}
        title={t.groupHint}
        defaultValue={todo?.group ?? group}
        maxLength={MAX_TODO_GROUP}
        list={listId}
        className={`${input} flex-[1_1_140px]`}
      />
      <datalist id={listId}>
        {groups.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <button
        type="submit"
        disabled={busy}
        className="btn btn-primary btn-sm pointer-coarse:min-h-11"
      >
        {t.save}
      </button>
      <button type="button" onClick={onCancel} className="btn btn-sm pointer-coarse:min-h-11">
        {t.cancel}
      </button>
    </form>
  );
}

export function SheetTodos({
  worldSlug,
  sheetId,
  todos,
  canEdit,
}: {
  worldSlug: string;
  sheetId: string;
  todos: SheetTodo[];
  canEdit: boolean;
}) {
  const layout = useSheetLayout(sheetId);
  const [shown, mark] = useOptimistic(todos, (current, change: { id: string; done: boolean }) =>
    current.map((one) => (one.id === change.id ? { ...one, done: change.done } : one)),
  );
  // «new» = el formulario de uno nuevo; si no, el id del que se está cambiando
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const run = (task: () => Promise<ExtrasOutcome>, change?: { id: string; done: boolean }) =>
    start(async () => {
      if (change) mark(change);
      const outcome = await task();
      setError(outcome.ok ? null : outcome.error);
      if (outcome.ok && !change) setOpen(null);
    });
  const groups = groupTodos(shown);
  const names = groups.map((one) => one.name).filter((name) => name !== "");
  // Sin pendientes, a quien solo mira no se le muestra una sección vacía
  if (!canEdit && todos.length === 0) return null;

  return (
    <FoldSection
      sheetId={sheetId}
      foldKey="todos"
      title={t.title}
      icon={<CheckSquareIcon size={20} aria-hidden />}
      count={
        shown.length > 0 ? t.count(shown.filter((one) => one.done).length, shown.length) : undefined
      }
      actions={
        canEdit && (
          <button
            type="button"
            aria-expanded={open === "new"}
            onClick={() => setOpen(open === "new" ? null : "new")}
            className="btn btn-sm pointer-coarse:min-h-11"
          >
            <PlusIcon size={14} aria-hidden />
            {t.add}
          </button>
        )
      }
    >
      <div className="flex flex-col gap-2.5">
        {error && (
          <p role="alert" className="text-wiki-danger text-sm">
            {error}
          </p>
        )}
        {canEdit && open === "new" && (
          <TodoForm
            groups={names}
            busy={busy}
            onSave={(group, text) =>
              run(() => saveTodo({ worldSlug, sheetId, todoId: null, group, text }))
            }
            onCancel={() => setOpen(null)}
          />
        )}
        {shown.length === 0 && open !== "new" && (
          <p className="text-wiki-muted text-sm">{t.empty}</p>
        )}
        <div className="grid items-start gap-2.5 pane-md:grid-cols-2">
          {groups.map((group) => (
            <FoldCard
              key={group.name}
              title={group.name || t.noGroup}
              count={t.count(group.done, group.items.length)}
              folded={layout.folded(`todos:${group.name}`)}
              onToggle={() => layout.toggleFold(`todos:${group.name}`)}
            >
              <ul className="flex flex-col gap-1">
                {group.items.map((todo) =>
                  open === todo.id ? (
                    <li key={todo.id}>
                      <TodoForm
                        groups={names}
                        todo={todo}
                        busy={busy}
                        onSave={(name, text) =>
                          run(() =>
                            saveTodo({ worldSlug, sheetId, todoId: todo.id, group: name, text }),
                          )
                        }
                        onCancel={() => setOpen(null)}
                      />
                    </li>
                  ) : (
                    <li key={todo.id} className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        aria-label={todo.text}
                        checked={todo.done}
                        disabled={!canEdit}
                        onChange={(event) => {
                          const done = event.target.checked;
                          run(() => setTodoDone({ worldSlug, todoId: todo.id, done }), {
                            id: todo.id,
                            done,
                          });
                        }}
                        className="mt-1.5 size-4 shrink-0 pointer-coarse:mt-2.5 pointer-coarse:size-6"
                      />
                      <span
                        className={`min-w-0 flex-1 py-1 break-words pointer-coarse:py-2.5 ${todo.done ? "line-through opacity-60" : ""}`}
                      >
                        <LinkedText text={todo.text} />
                      </span>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            aria-label={t.edit(todo.text)}
                            title={t.edit(todo.text)}
                            onClick={() => setOpen(todo.id)}
                            className={iconButton}
                          >
                            <PencilSimpleIcon size={14} aria-hidden />
                          </button>
                          <button
                            type="button"
                            aria-label={t.remove(todo.text)}
                            title={t.remove(todo.text)}
                            disabled={busy}
                            onClick={() => run(() => deleteTodo({ worldSlug, todoId: todo.id }))}
                            className={iconButton}
                          >
                            <TrashIcon size={14} aria-hidden />
                          </button>
                        </>
                      )}
                    </li>
                  ),
                )}
              </ul>
            </FoldCard>
          ))}
        </div>
      </div>
    </FoldSection>
  );
}
