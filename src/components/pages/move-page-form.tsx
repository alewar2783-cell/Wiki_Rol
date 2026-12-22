"use client";

import { useActionState } from "react";
import { es } from "@/i18n/es";
import { movePageTo } from "@/server/actions/pages";
import type { FormState } from "@/server/actions/worlds";

type Props = {
  worldId: string;
  pageId: string;
  currentParentId: string | null;
  /** Destinos posibles (ya sin la propia página ni su rama), con sangría según la profundidad. */
  targets: { id: string; label: string }[];
  /** Se movió (el menú del árbol se cierra). */
  onDone?: () => void;
};

const initialState: FormState = { error: null };

// "Mover a…": alternativa a arrastrar en el árbol, pensada para el móvil (TREE-04).
export function MovePageForm({ worldId, pageId, currentParentId, targets, onDone }: Props) {
  const [state, formAction, pending] = useActionState(
    async (previous: FormState, formData: FormData) => {
      const result = await movePageTo(previous, formData);
      if (!result.error) onDone?.();
      return result;
    },
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="worldId" value={worldId} />
      <input type="hidden" name="pageId" value={pageId} />
      <label className="text-sm font-bold" htmlFor={`move-${pageId}`}>
        {es.pages.moveTo}
      </label>
      <div className="flex gap-2">
        <select
          key={currentParentId ?? "root"}
          id={`move-${pageId}`}
          name="parentId"
          defaultValue={currentParentId ?? ""}
          className="border-wiki-border bg-wiki-bg rounded-wiki min-w-0 flex-1 border px-2 py-1 text-sm"
        >
          <option value="">{es.pages.moveRoot}</option>
          {targets.map((target) => (
            <option key={target.id} value={target.id}>
              {target.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={pending}
          className="border-wiki-accent text-wiki-accent rounded-wiki border px-3 py-1 text-sm font-bold disabled:opacity-60"
        >
          {pending ? es.pages.saving : es.pages.move}
        </button>
      </div>
      {state.error && <p className="text-wiki-danger text-xs">{state.error}</p>}
    </form>
  );
}
