"use client";

import { PlusIcon } from "@/components/icons/plus";
import { useActionState, useEffect, useRef } from "react";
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
  const formRef = useRef<HTMLFormElement>(null);
  // Un segundo envío (doble clic, Enter repetido) no crea otra cosa mientras la primera sigue en marcha
  const busy = useRef(false);

  useEffect(() => {
    busy.current = false;
    if (state.done) formRef.current?.reset();
  }, [state]);

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={(event) => {
        if (busy.current) event.preventDefault();
        else busy.current = true;
      }}
      className="flex flex-col gap-1"
    >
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
      {state.done && !pending && (
        <p aria-live="polite" className="text-wiki-muted text-xs">
          {es.worlds.createdNamed(state.done)}
        </p>
      )}
      {state.error && (
        <p aria-live="polite" className="text-wiki-danger text-xs">
          {state.error}
        </p>
      )}
    </form>
  );
}
