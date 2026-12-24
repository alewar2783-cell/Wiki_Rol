"use client";

import { useActionState } from "react";
import { holdPageCode } from "@/components/pages/canonical-page-path";
import { es } from "@/i18n/es";
import { renamePage } from "@/server/actions/pages";
import type { FormState } from "@/server/actions/worlds";

const initialState: FormState = { error: null };

// Cambiar el título de una página (GM).
export function RenamePageForm({
  pageId,
  title,
  onDone,
}: {
  pageId: string;
  title: string;
  /** Se guardó (el menú del árbol se cierra). */
  onDone?: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    async (previous: FormState, formData: FormData) => {
      holdPageCode(pageId);
      const result = await renamePage(previous, formData);
      if (!result.error) onDone?.();
      return result;
    },
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="pageId" value={pageId} />
      <label className="text-sm font-bold" htmlFor={`rename-${pageId}`}>
        {es.pages.rename}
      </label>
      <div className="flex gap-2">
        <input
          id={`rename-${pageId}`}
          name="title"
          required
          maxLength={200}
          defaultValue={title}
          className="border-wiki-border bg-wiki-bg rounded-wiki min-w-0 flex-1 border px-2 py-1 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="border-wiki-accent text-wiki-accent rounded-wiki border px-3 py-1 text-sm font-bold disabled:opacity-60"
        >
          {pending ? es.pages.saving : es.pages.save}
        </button>
      </div>
      {state.error && <p className="text-wiki-danger text-xs">{state.error}</p>}
    </form>
  );
}
