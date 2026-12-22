"use client";

import { useActionState } from "react";
import { settingsInput, settingsSelect } from "@/components/settings/parts";
import { es } from "@/i18n/es";
import { createUnassignedCharacter } from "@/server/actions/gm-characters";
import type { FormState } from "@/server/actions/worlds";

const initialState: FormState = { error: null };
const t = es.gmCharacters;

// «Nuevo personaje» del GM: el nombre y su partida; después sigue la pantalla de importar la ficha.
export function NewCharacterForm({
  worldSlug,
  playthroughs,
  currentId,
}: {
  worldSlug: string;
  playthroughs: { id: string; label: string }[];
  /** La partida que se propone (la que está en curso). */
  currentId: string | null;
}) {
  const [state, formAction, pending] = useActionState(createUnassignedCharacter, initialState);
  return (
    <form action={formAction} className="flex flex-col gap-1.5">
      <input type="hidden" name="worldSlug" value={worldSlug} />
      <div className="flex flex-wrap items-center gap-2">
        <input
          name="name"
          required
          autoFocus
          maxLength={120}
          placeholder={t.namePlaceholder}
          aria-label={t.namePlaceholder}
          className={`${settingsInput} min-w-[min(12rem,100%)] flex-1`}
        />
        <select
          name="playthroughId"
          defaultValue={currentId ?? playthroughs[0]?.id}
          aria-label={t.inPlaythrough}
          className={settingsSelect}
        >
          {playthroughs.map((one) => (
            <option key={one.id} value={one.id}>
              {one.label}
            </option>
          ))}
        </select>
        <button type="submit" disabled={pending} className="btn btn-sm btn-primary">
          {pending ? es.worlds.adding : t.add}
        </button>
      </div>
      <p className="text-wiki-muted text-[12.5px]">{t.newCharacterHint}</p>
      <p aria-live="polite" className="text-wiki-danger text-xs">
        {state.error}
      </p>
    </form>
  );
}
