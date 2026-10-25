"use client";

import { useActionState, useState } from "react";
import { es } from "@/i18n/es";
import { slugify } from "@/lib/slug";
import { createWorld, type FormState } from "@/server/actions/worlds";

const initialState: FormState = { error: null };
const inputClass =
  "border-wiki-border bg-wiki-bg rounded-wiki w-full border px-3 py-2 text-wiki-text placeholder:text-wiki-muted";

// Formulario "Nuevo mundo". La dirección web se propone sola a partir del nombre,
// pero se puede cambiar a mano.
export function CreateWorldForm() {
  const [state, formAction, pending] = useActionState(createWorld, initialState);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const shownSlug = slugTouched ? slug : slugify(name);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        {es.worlds.nameLabel}
        <input
          name="name"
          required
          maxLength={120}
          placeholder={es.worlds.namePlaceholder}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={inputClass}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        {es.worlds.slugLabel}
        <input
          name="slug"
          maxLength={60}
          value={shownSlug}
          onChange={(event) => {
            setSlugTouched(true);
            setSlug(slugify(event.target.value));
          }}
          className={`${inputClass} font-mono`}
        />
        <span className="text-wiki-muted text-xs">
          {es.worlds.slugHint} <span className="font-mono">/w/{shownSlug || "…"}</span>
        </span>
      </label>

      <label className="flex flex-col gap-1 text-sm">
        {es.worlds.descriptionLabel}
        <textarea name="description" rows={3} className={inputClass} />
      </label>

      <p aria-live="polite" className="text-wiki-danger min-h-5 text-sm">
        {state.error}
      </p>

      <button
        type="submit"
        disabled={pending}
        className="bg-wiki-accent text-wiki-bg rounded-wiki px-4 py-3 font-bold hover:brightness-110 disabled:opacity-60"
      >
        {pending ? es.worlds.creating : es.worlds.create}
      </button>
    </form>
  );
}
