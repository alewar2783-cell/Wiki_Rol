"use client";

import { useActionState } from "react";
import { es } from "@/i18n/es";
import { joinPlaythrough } from "@/server/actions/invites";
import type { FormState } from "@/server/actions/worlds";

const initialState: FormState = { error: null };

// Aceptar un enlace de personaje: no se elige nada, el personaje ya viene preparado por el GM.
export function ClaimForm({ code }: { code: string }) {
  const [state, formAction, pending] = useActionState(joinPlaythrough, initialState);
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="claim" value="1" />
      <p aria-live="polite" className="text-wiki-danger min-h-5 text-sm">
        {state.error}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="bg-wiki-accent text-wiki-bg rounded-wiki px-4 py-3 font-bold hover:brightness-110 disabled:opacity-60"
      >
        {pending ? es.invites.joining : es.gmCharacters.claimJoin}
      </button>
    </form>
  );
}
