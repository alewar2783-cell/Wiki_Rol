"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { es } from "@/i18n/es";
import { updateCharacter } from "@/server/actions/settings";
import type { FormState } from "@/server/actions/worlds";
import type { CharacterSummary } from "@/server/queries/worlds";
import { Initial, linedItem, settingsInput, settingsSelect } from "./parts";

const initialState: FormState = { error: null };
const t = es.settings;

// Una fila de personaje (R-03): el estado se guarda al elegirlo; el nombre se corrige con el lápiz.
export function CharacterForm({
  character,
  sheetHref,
}: {
  character: CharacterSummary;
  /** Su ficha, si tiene una. */
  sheetHref?: string | undefined;
}) {
  const [state, formAction, pending] = useActionState(updateCharacter, initialState);
  const [renaming, setRenaming] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form ref={formRef} action={formAction} className={linedItem}>
      <input type="hidden" name="characterId" value={character.id} />
      <Initial name={character.name} />
      {renaming ? (
        <span className="flex min-w-[min(12rem,100%)] flex-1 items-center gap-2">
          <input
            name="name"
            required
            autoFocus
            maxLength={80}
            defaultValue={character.name}
            aria-label={t.nameLabel}
            className={`${settingsInput} flex-1`}
          />
          <button type="submit" disabled={pending} className="btn btn-sm btn-primary">
            {pending ? t.saving : t.save}
          </button>
        </span>
      ) : (
        <span className="min-w-[min(9rem,100%)] flex-1">
          <input type="hidden" name="name" value={character.name} />
          <span className="flex items-center gap-1">
            <b className="min-w-0 text-[14px] font-semibold break-words">{character.name}</b>
            <button
              type="button"
              aria-label={t.renameCharacter(character.name)}
              title={t.renameCharacter(character.name)}
              onClick={() => setRenaming(true)}
              className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki grid size-11 shrink-0 place-items-center md:size-6"
            >
              <PencilSimpleIcon size={13} />
            </button>
          </span>
          <span className="text-wiki-muted block text-[12.5px]">
            {[character.playerName ?? t.noPlayer, ...character.playthroughNames].join(" · ")}
          </span>
        </span>
      )}
      <span className="ml-auto flex items-center gap-2">
        <select
          name="status"
          defaultValue={character.status}
          disabled={pending}
          aria-label={`${character.name}: estado`}
          onChange={() => formRef.current?.requestSubmit()}
          className={settingsSelect}
        >
          {(["active", "retired", "dead"] as const).map((status) => (
            <option key={status} value={status}>
              {t.characterStatus[status]}
            </option>
          ))}
        </select>
        {sheetHref && (
          <Link
            href={sheetHref}
            aria-label={t.sheetOf(character.name)}
            className="btn btn-sm max-md:min-h-11"
          >
            {es.playerSheets.sheet}
          </Link>
        )}
      </span>
      {state.error && <p className="text-wiki-danger w-full text-xs">{state.error}</p>}
    </form>
  );
}
