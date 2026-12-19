"use client";

import { LayoutIcon } from "@/components/icons/layout";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { saveAsTemplate } from "@/server/actions/templates";

// Herramientas del GM: "Guardar como plantilla" (TPL-01). Copia la página tal como está.
export function SaveAsTemplate({ pageId, title }: { pageId: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-wiki-link flex items-center gap-1 self-start text-sm hover:underline"
        >
          <LayoutIcon size={14} /> {es.templates.saveAs}
        </button>
        {message && (
          <p className={`text-xs ${message.error ? "text-wiki-danger" : "text-wiki-muted"}`}>
            {message.text}
          </p>
        )}
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get("name") ?? "");
        startTransition(async () => {
          const result = await saveAsTemplate(pageId, name);
          setMessage(
            result.error
              ? { error: true, text: result.error }
              : { error: false, text: es.templates.saved },
          );
          if (!result.error) setOpen(false);
        });
      }}
    >
      <label className="text-sm font-bold" htmlFor="template-name">
        {es.templates.saveAs}
      </label>
      <p className="text-wiki-muted text-xs">{es.templates.saveAsHint}</p>
      <div className="flex gap-2">
        <input
          id="template-name"
          name="name"
          required
          autoFocus
          maxLength={80}
          defaultValue={title}
          aria-label={es.templates.nameLabel}
          className="border-wiki-border bg-wiki-bg rounded-wiki min-w-0 flex-1 border px-2 py-1 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-xs font-bold disabled:opacity-60"
        >
          {es.infobox.add}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-wiki-muted text-xs">
          {es.infobox.cancel}
        </button>
      </div>
    </form>
  );
}
