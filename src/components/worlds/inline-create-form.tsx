"use client";

import { type ReactNode, useActionState, useEffect, useRef } from "react";
import { settingsInput } from "@/components/settings/parts";
import { es } from "@/i18n/es";
import type { FormState } from "@/server/actions/worlds";

type InlineCreateFormProps = {
  /** La Server Action que crea la cosa (campaña o partida). */
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  /** Campos ocultos que la acción necesita (worldId, campaignId…). */
  hidden: Record<string, string>;
  label: string;
  placeholder: string;
  /** Un campo más junto al nombre (en qué campaña va la partida). */
  children?: ReactNode;
};

const initialState: FormState = { error: null };

// Formulario de una línea «nombre + Añadir», para que el GM cree campañas y partidas en Ajustes.
export function InlineCreateForm({
  action,
  hidden,
  label,
  placeholder,
  children,
}: InlineCreateFormProps) {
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
      <div className="flex flex-wrap items-center gap-2">
        <input
          name="name"
          required
          maxLength={120}
          aria-label={label}
          placeholder={placeholder}
          className={`${settingsInput} min-w-[min(12rem,100%)] flex-1`}
          autoFocus
        />
        {children}
        <button type="submit" disabled={pending} className="btn btn-sm btn-primary">
          {pending ? es.worlds.adding : es.worlds.add}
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
