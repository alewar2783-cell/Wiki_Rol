"use client";

import { useActionState } from "react";
import { es } from "@/i18n/es";
import { updateWorld } from "@/server/actions/settings";
import { settingsInput } from "./parts";
import type { FormState } from "@/server/actions/worlds";

const initialState: FormState = { error: null };
const labelClass = "text-wiki-soft flex flex-col gap-1.5 text-[12.5px] font-semibold";
const inputClass = `${settingsInput} text-wiki-text font-normal`;

// Nombre y descripción del mundo (GM). Con `id`, el botón de guardar es el del pie del popup de Ajustes
// (`<button form={id}>`) y acá no se dibuja ninguno.
export function WorldSettingsForm({
  worldId,
  name,
  description,
  id,
}: {
  worldId: string;
  name: string;
  description: string | null;
  id?: string;
}) {
  const [state, formAction, pending] = useActionState(updateWorld, initialState);

  return (
    <form id={id} action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="worldId" value={worldId} />
      <label className={labelClass}>
        {es.settings.nameLabel}
        <input name="name" required maxLength={80} defaultValue={name} className={inputClass} />
      </label>
      <label className={labelClass}>
        {es.settings.descriptionLabel}
        <textarea
          name="description"
          rows={2}
          maxLength={500}
          defaultValue={description ?? ""}
          className={inputClass}
        />
      </label>
      {id ? (
        <p aria-live="polite" className={state.error ? "text-wiki-danger text-sm" : "sr-only"}>
          {pending ? es.settings.saving : state.error}
        </p>
      ) : (
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={pending}
            className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1.5 text-sm font-bold disabled:opacity-60"
          >
            {pending ? es.settings.saving : es.settings.save}
          </button>
          {state.error && <p className="text-wiki-danger text-sm">{state.error}</p>}
        </div>
      )}
    </form>
  );
}
