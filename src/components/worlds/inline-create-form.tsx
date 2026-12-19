"use client";

import { PlusIcon } from "@/components/icons/plus";
import { useActionState } from "react";
import { es } from "@/i18n/es";
import type { FormState } from "@/server/actions/worlds";

type InlineCreateFormProps = {
  /** La Server Action que crea la cosa (campaña o partida). */
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  /** Campos ocultos que la acción necesita (worldId, campaignId…). */
  hidden: Record<string, string>;
  label: string;
  placeholder: string;
};

const initialState: FormState = { error: null };

// Formulario de una línea "nombre + Añadir", para que el GM cree campañas y partidas
// sin salir de la portada del mundo.
export function InlineCreateForm({ action, hidden, label, placeholder }: InlineCreateFormProps) {
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-1">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="flex gap-2">
        <input
          name="name"
          required
          maxLength={120}
          aria-label={label}
          placeholder={placeholder}
          className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted min-w-0 flex-1 border px-3 py-1.5 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="border-wiki-accent text-wiki-accent rounded-wiki hover:bg-wiki-panel flex items-center gap-1 border px-3 py-1.5 text-sm font-bold disabled:opacity-60"
        >
          <PlusIcon size={14} />
          {pending ? es.worlds.adding : label}
        </button>
      </div>
      {state.error && (
        <p aria-live="polite" className="text-wiki-danger text-xs">
          {state.error}
        </p>
      )}
    </form>
  );
}
