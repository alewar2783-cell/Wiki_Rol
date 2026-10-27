"use client";

import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { setPageAliases } from "@/server/actions/mentions";

// Alias de una página (NAV-04): otros nombres para encontrarla al buscar o al mencionarla (GM).
export function AliasesForm({ pageId, aliases }: { pageId: string; aliases: string[] }) {
  const [text, setText] = useState(aliases.join(", "));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await setPageAliases(pageId, text);
          setError(result.error);
          setSaved(!result.error);
          if (result.aliases) setText(result.aliases.join(", "));
        });
      }}
    >
      <label className="text-sm font-bold" htmlFor={`aliases-${pageId}`}>
        {es.mentions.aliasesLabel}
      </label>
      <p className="text-wiki-muted text-xs">{es.mentions.aliasesHint}</p>
      <div className="flex gap-2">
        <input
          id={`aliases-${pageId}`}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setSaved(false);
          }}
          maxLength={2200}
          placeholder="Rey Aldric, El Viejo"
          className="border-wiki-border bg-wiki-bg rounded-wiki min-w-0 flex-1 border px-2 py-1 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="border-wiki-accent text-wiki-accent rounded-wiki border px-3 py-1 text-sm font-bold disabled:opacity-60"
        >
          {pending ? es.pages.saving : es.pages.save}
        </button>
      </div>
      {error && <p className="text-wiki-danger text-xs">{error}</p>}
      {saved && <p className="text-wiki-success text-xs">{es.pages.saved}</p>}
    </form>
  );
}
