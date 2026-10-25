"use client";

import { useActionState, useState } from "react";
import { es } from "@/i18n/es";
import { joinPlaythrough } from "@/server/actions/invites";
import type { FormState } from "@/server/actions/worlds";

type Props = { code: string; myCharacters: { id: string; name: string }[] };

const initialState: FormState = { error: null };

// Formulario para unirse a una partida: elegir uno de tus personajes de ese mundo
// (el mismo personaje puede jugar varias partidas, W-04) o crear uno nuevo.
export function JoinForm({ code, myCharacters }: Props) {
  const [state, formAction, pending] = useActionState(joinPlaythrough, initialState);
  const [choice, setChoice] = useState(myCharacters[0]?.id ?? "new");

  return (
    <form action={formAction} className="flex flex-col gap-4 text-left">
      <input type="hidden" name="code" value={code} />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-bold">{es.invites.chooseCharacter}</legend>
        {myCharacters.map((character) => (
          <label key={character.id} className="flex items-center gap-2">
            <input
              type="radio"
              name="characterId"
              value={character.id}
              checked={choice === character.id}
              onChange={() => setChoice(character.id)}
            />
            🧝 {character.name}
          </label>
        ))}
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="characterId"
            value="new"
            checked={choice === "new"}
            onChange={() => setChoice("new")}
          />
          {es.invites.newCharacter}
        </label>
      </fieldset>

      {choice === "new" && (
        <label className="flex flex-col gap-1 text-sm">
          {es.invites.characterNameLabel}
          <input
            name="characterName"
            required
            maxLength={120}
            placeholder={es.invites.characterNamePlaceholder}
            className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted border px-3 py-2"
          />
        </label>
      )}

      <p aria-live="polite" className="text-wiki-danger min-h-5 text-sm">
        {state.error}
      </p>

      <button
        type="submit"
        disabled={pending}
        className="bg-wiki-accent text-wiki-bg rounded-wiki px-4 py-3 font-bold hover:brightness-110 disabled:opacity-60"
      >
        {pending ? es.invites.joining : es.invites.join}
      </button>
    </form>
  );
}
