"use client";

import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { loadTemplateBase } from "@/server/actions/template-base";

const t = es.pageTemplates.base;

/** «Empezar con la base»: suma las plantillas de fábrica que falten, sin tocar las que ya están. */
export function BaseButton({ worldSlug, empty }: { worldSlug: string; empty: boolean }) {
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const load = () =>
    start(async () => {
      setMessage(null);
      const { error, added } = await loadTemplateBase(worldSlug);
      setMessage(
        error
          ? { error: true, text: error }
          : { error: false, text: added > 0 ? t.loaded(added) : t.complete },
      );
    });
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={load}
        className={`btn btn-sm ${empty ? "btn-primary" : ""}`}
      >
        {pending ? t.loading : empty ? t.start : t.add}
      </button>
      <p className="text-wiki-muted text-[12.5px]">{t.hint}</p>
      {message && (
        <p
          role={message.error ? "alert" : "status"}
          className={`text-sm ${message.error ? "text-wiki-danger" : ""}`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
