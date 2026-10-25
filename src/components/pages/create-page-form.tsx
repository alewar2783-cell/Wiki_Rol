"use client";

import { Plus } from "lucide-react";
import { useActionState, useState } from "react";
import { es } from "@/i18n/es";
import { createPage } from "@/server/actions/pages";
import type { FormState } from "@/server/actions/worlds";

type Props = {
  worldId: string;
  worldSlug: string;
  parentId?: string;
  /** Texto del botón que abre el formulario. */
  label: string;
};

const initialState: FormState = { error: null };

// Formulario plegable para que el GM cree una página o carpeta (nace oculta).
export function CreatePageForm({ worldId, worldSlug, parentId, label }: Props) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(createPage, initialState);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-wiki-link flex items-center gap-1 px-2 py-1 text-xs hover:underline"
      >
        <Plus size={12} /> {label}
      </button>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-2 px-2 py-1 text-sm">
      <input type="hidden" name="worldId" value={worldId} />
      <input type="hidden" name="worldSlug" value={worldSlug} />
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <input
        name="title"
        required
        autoFocus
        maxLength={200}
        aria-label={es.pages.titleLabel}
        placeholder={es.pages.titlePlaceholder}
        className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted border px-2 py-1"
      />
      <div className="flex items-center gap-3 text-xs">
        <label className="flex items-center gap-1">
          <input type="radio" name="kind" value="page" defaultChecked /> {es.pages.kindPage}
        </label>
        <label className="flex items-center gap-1">
          <input type="radio" name="kind" value="folder" /> {es.pages.kindFolder}
        </label>
      </div>
      {state.error && <p className="text-wiki-danger text-xs">{state.error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-xs font-bold disabled:opacity-60"
        >
          {pending ? es.pages.creating : es.pages.create}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-wiki-muted text-xs hover:underline"
        >
          ✕
        </button>
      </div>
    </form>
  );
}
