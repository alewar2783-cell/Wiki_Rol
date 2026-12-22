"use client";

import { useActionState } from "react";
import { es } from "@/i18n/es";
import { updateCharacter } from "@/server/actions/settings";
import type { FormState } from "@/server/actions/worlds";
import type { CharacterSummary } from "@/server/queries/worlds";

const initialState: FormState = { error: null };
const inputClass = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";

// Una fila de personaje: el GM corrige nombre y estado (R-03).
export function CharacterForm({ character }: { character: CharacterSummary }) {
  const [state, formAction, pending] = useActionState(updateCharacter, initialState);

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="characterId" value={character.id} />
      <input
        name="name"
        required
        maxLength={80}
        defaultValue={character.name}
        aria-label={es.settings.nameLabel}
        className={`${inputClass} min-w-0 flex-1`}
      />
      <select
        name="status"
        defaultValue={character.status}
        aria-label={`${character.name}: estado`}
        className={inputClass}
      >
        {(["active", "retired", "dead"] as const).map((status) => (
          <option key={status} value={status}>
            {es.settings.characterStatus[status]}
          </option>
        ))}
      </select>
      <span className="text-wiki-muted text-xs">
        {[
          character.playerName ? es.settings.playerOf(character.playerName) : es.settings.noPlayer,
          ...character.playthroughNames,
        ].join(" · ")}
      </span>
      <button
        type="submit"
        disabled={pending}
        className="border-wiki-accent text-wiki-accent rounded-wiki border px-2 py-1 text-xs font-bold disabled:opacity-60"
      >
        {pending ? es.settings.saving : es.settings.save}
      </button>
      {state.error && <p className="text-wiki-danger w-full text-xs">{state.error}</p>}
    </form>
  );
}
