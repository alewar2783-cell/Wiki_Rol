"use client";

import { useState, useTransition } from "react";
import { LayoutIcon } from "@/components/icons/layout";
import { es } from "@/i18n/es";
import { discardTemplateDraft, saveTemplateDraft } from "@/server/actions/templates";
import { settleAutosave } from "./settle";

const t = es.pageTemplates;

type Props = { worldSlug: string; pageId: string; templateId: string; name: string };

/** Arriba del borrador de una plantilla: qué se está editando, guardarlo o descartarlo. */
export function DraftBar({ worldSlug, pageId, templateId, name }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      setError(null);
      if (!(await settleAutosave())) return setError(t.errors.unsaved);
      // Si sale bien, la acción lleva a Ajustes
      setError((await saveTemplateDraft({ worldSlug, pageId, templateId }))?.error ?? null);
    });
  const discard = () => {
    if (!window.confirm(t.confirmDiscard)) return;
    start(async () => {
      await settleAutosave();
      setError((await discardTemplateDraft({ worldSlug, pageId }))?.error ?? null);
    });
  };

  return (
    <section
      aria-label={t.editing(name)}
      className="wiki-float bg-wiki-canvas sticky top-2 z-30 flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5"
    >
      <LayoutIcon size={18} className="text-wiki-muted shrink-0" />
      <span className="min-w-[min(12rem,100%)] flex-1">
        <b className="block text-[14px] break-words">{t.editing(name)}</b>
        <span className="text-wiki-muted block text-[12.5px]">{t.editingHint}</span>
      </span>
      <span className="ml-auto flex gap-2">
        <button type="button" disabled={pending} onClick={discard} className="btn">
          {t.discard}
        </button>
        <button type="button" disabled={pending} onClick={save} className="btn btn-primary">
          {pending ? t.saving : t.saveTemplate}
        </button>
      </span>
      {error && (
        <p role="alert" className="text-wiki-danger basis-full text-sm">
          {error}
        </p>
      )}
    </section>
  );
}
