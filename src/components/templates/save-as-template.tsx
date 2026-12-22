"use client";

import { useState, useTransition } from "react";
import { LayoutIcon } from "@/components/icons/layout";
import { settingsInput, settingsSelect } from "@/components/settings/parts";
import { es } from "@/i18n/es";
import type { TemplateKind } from "@/lib/templates/kinds";
import { saveAsTemplate, saveOverTemplate } from "@/server/actions/templates";
import { KindSelect } from "./kind-select";
import { settleAutosave } from "./settle";
import { useSaveOver } from "./use-save-over";

const t = es.pageTemplates;

type Props = {
  worldSlug: string;
  pageId: string;
  title: string;
  templates: { id: string; name: string }[];
};

// Herramientas del GM: «Guardar como plantilla» (TPL-01). Copia la página tal como está, en una plantilla nueva o sobre
// una que se elige a propósito.
export function SaveAsTemplate({ worldSlug, pageId, title, templates }: Props) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState("");
  const [name, setName] = useState(title.slice(0, 80));
  const [kind, setKind] = useState<TemplateKind>("other");
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const over = useSaveOver(saveOverTemplate, (filled) => {
    setMessage({ error: false, text: filled > 0 ? t.fill.savedAndAdded(filled) : t.savedAs });
    setOpen(false);
  });
  const busy = pending || over.pending;

  const submit = () => {
    const chosen = templates.find((template) => template.id === target);
    if (chosen) {
      setMessage(null);
      return over.start({ worldSlug, pageId, templateId: chosen.id }, chosen.name);
    }
    start(async () => {
      setMessage(null);
      if (!(await settleAutosave())) return setMessage({ error: true, text: t.errors.unsaved });
      const result = await saveAsTemplate({ worldSlug, pageId, name, kind });
      if (result.error) return setMessage({ error: true, text: result.error });
      setMessage({ error: false, text: t.savedAs });
      setOpen(false);
    });
  };

  const shown = over.error ? { error: true, text: over.error } : message;
  const note = shown && (
    <p
      role={shown.error ? "alert" : "status"}
      className={`text-xs ${shown.error ? "text-wiki-danger" : "text-wiki-muted"}`}
    >
      {shown.text}
    </p>
  );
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
        {note}
      </div>
    );
  }
  return (
    <form
      aria-label={es.templates.saveAs}
      className="flex w-full flex-col gap-2 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <b>{es.templates.saveAs}</b>
      <p className="text-wiki-muted text-xs">{target ? t.replaceHint : es.templates.saveAsHint}</p>
      {templates.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className="text-wiki-muted text-[12.5px] font-semibold">{t.target}</span>
          <select
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            className={`${settingsSelect} max-md:h-11`}
          >
            <option value="">{t.newTarget}</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {t.replaceTarget(template.name)}
              </option>
            ))}
          </select>
        </label>
      )}
      {!target && (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-wiki-muted text-[12.5px] font-semibold">
              {es.templates.nameLabel}
            </span>
            <input
              required
              autoFocus
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={settingsInput}
            />
          </label>
          <KindSelect value={kind} onChange={setKind} />
        </>
      )}
      {note}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn btn-sm">
          {t.cancel}
        </button>
        <button type="submit" disabled={busy} className="btn btn-sm btn-primary">
          {busy ? t.saving : target ? t.replace : t.save}
        </button>
      </div>
      {over.dialog}
    </form>
  );
}
