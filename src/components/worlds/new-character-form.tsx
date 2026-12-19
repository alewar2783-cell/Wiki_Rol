"use client";

import { useActionState } from "react";
import { es } from "@/i18n/es";
import { createUnassignedCharacter } from "@/server/actions/gm-characters";
import type { FormState } from "@/server/actions/worlds";

const initialState: FormState = { error: null };

// «Nuevo personaje» del GM: solo el nombre; después sigue la pantalla de importar la ficha.
export function NewCharacterForm({
  worldSlug,
  playthroughId,
}: {
  worldSlug: string;
  playthroughId: string;
}) {
  const [state, formAction, pending] = useActionState(createUnassignedCharacter, initialState);
  return (
    <form action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="worldSlug" value={worldSlug} />
      <input type="hidden" name="playthroughId" value={playthroughId} />
      <div className="flex gap-2">
        <input
          name="name"
          required
          maxLength={120}
          placeholder={es.gmCharacters.namePlaceholder}
          aria-label={es.gmCharacters.newCharacter}
          className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted min-w-0 flex-1 border px-2 py-1 text-xs"
        />
        <button
          type="submit"
          disabled={pending}
          className="text-wiki-link text-xs hover:underline disabled:opacity-60"
        >
          + {es.gmCharacters.newCharacter}
        </button>
      </div>
      <p className="text-wiki-muted text-xs">{es.gmCharacters.newCharacterHint}</p>
      <p aria-live="polite" className="text-wiki-danger text-xs">
        {state.error}
      </p>
    </form>
  );
}
