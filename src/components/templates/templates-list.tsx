"use client";

import { type FormEvent, useId, useState, useTransition } from "react";
import { FileTextIcon } from "@/components/icons/file-text";
import { PlusIcon } from "@/components/icons/plus";
import { PageIconInWorld } from "@/components/pages/page-icon-in-world";
import { Chip, settingsInput, settingsRow } from "@/components/settings/parts";
import { es } from "@/i18n/es";
import type { TemplateKind } from "@/lib/templates/kinds";
import { hasPageIcon } from "@/lib/theme/page-icon";
import {
  createTemplate,
  deleteTemplate,
  duplicateTemplate,
  editTemplate,
  undoTemplateFill,
  updateTemplate,
} from "@/server/actions/templates";
import type { TemplateSummary } from "@/server/queries/templates";
import { BaseButton } from "./base-button";
import { KindSelect } from "./kind-select";

const t = es.pageTemplates;

/** Una acción que puede fallar: mientras corre se apagan los botones y, si falla, se dice por qué. */
function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (action: () => Promise<{ error: string | null }>, onDone?: () => void) =>
    start(async () => {
      setError(null);
      // Una acción que lleva a otra pantalla no devuelve nada
      const result = await action();
      if (result?.error) setError(result.error);
      else onDone?.();
    });
  return { error, pending, run };
}

const Problem = ({ text }: { text: string | null }) =>
  text && (
    <p role="alert" className="text-wiki-danger text-sm">
      {text}
    </p>
  );

// Ajustes del mundo: las plantillas de página. Editar el contenido abre un borrador en el editor de siempre.
export function TemplatesList({
  worldSlug,
  templates,
}: {
  worldSlug: string;
  templates: TemplateSummary[];
}) {
  return (
    <div className="flex flex-col gap-2">
      {templates.length === 0 && <p className="text-wiki-muted text-sm">{t.empty}</p>}
      {templates.length > 0 && (
        <ul className="flex flex-col gap-2">
          {templates.map((template) => (
            <TemplateItem key={template.id} worldSlug={worldSlug} template={template} />
          ))}
        </ul>
      )}
      <BaseButton worldSlug={worldSlug} empty={templates.length === 0} />
      <NewTemplate worldSlug={worldSlug} />
    </div>
  );
}

function TemplateItem({ worldSlug, template }: { worldSlug: string; template: TemplateSummary }) {
  const [open, setOpen] = useState(false);
  const [undone, setUndone] = useState<string | null>(null);
  const { error, pending, run } = useAction();
  const panel = useId();
  const target = { worldSlug, templateId: template.id };
  const { name, lastFill } = template;
  const undo = (batchId: string) => {
    if (!window.confirm(t.fill.confirmUndo)) return;
    run(async () => {
      const result = await undoTemplateFill({ worldSlug, batchId });
      if (!result.error) setUndone(t.fill.undone(result.kept));
      return result;
    });
  };
  return (
    <li className={settingsRow} aria-label={name}>
      <div className="flex min-h-[52px] flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2">
        <span aria-hidden className="flex w-5 shrink-0 justify-center">
          {hasPageIcon(template.icon) ? (
            <PageIconInWorld icon={template.icon} />
          ) : (
            <FileTextIcon size={16} className="text-wiki-muted" />
          )}
        </span>
        <span className="min-w-[min(12rem,100%)] flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <b className="text-[14px] break-words">{name}</b>
            {template.isDefault && <Chip>{t.default}</Chip>}
            {template.hasDraft && <Chip tone="gm">{t.pendingDraft}</Chip>}
          </span>
          {template.description && (
            <span className="block text-[12.5px] break-words">{template.description}</span>
          )}
          <span className="text-wiki-muted block text-[12.5px]">
            {[
              t.kinds[template.kind],
              t.summary(template.fields, template.sections),
              t.uses(template.uses),
            ].join(" · ")}
          </span>
        </span>
        <span className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {/* Editar el contenido es de escritorio, como el resto de los editores de plantillas */}
          <button
            type="button"
            disabled={pending}
            aria-label={t.editNamed(name)}
            onClick={() => run(() => editTemplate(target))}
            className="btn btn-sm max-md:hidden"
          >
            {t.edit}
          </button>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panel}
            aria-label={t.detailsNamed(name)}
            onClick={() => setOpen(!open)}
            className="btn btn-sm"
          >
            {t.details}
          </button>
          <button
            type="button"
            disabled={pending}
            aria-label={t.duplicateNamed(name)}
            onClick={() => run(() => duplicateTemplate(target))}
            className="btn btn-sm"
          >
            {t.duplicate}
          </button>
          <button
            type="button"
            disabled={pending}
            aria-label={t.deleteNamed(name)}
            onClick={() => {
              if (window.confirm(t.confirmDelete(name, template.uses)))
                run(() => deleteTemplate(target));
            }}
            className="btn btn-sm btn-quiet text-wiki-danger"
          >
            {t.delete}
          </button>
        </span>
        {lastFill && (
          <span className="text-wiki-muted flex basis-full flex-wrap items-center gap-x-2 text-[12.5px]">
            {t.fill.last(lastFill.pages)}
            <button
              type="button"
              disabled={pending}
              aria-label={t.fill.undoNamed(name)}
              onClick={() => undo(lastFill.batchId)}
              className="text-wiki-link hover:underline max-md:min-h-11"
            >
              {t.fill.undo}
            </button>
          </span>
        )}
        {undone && (
          <p role="status" className="text-wiki-muted basis-full text-[12.5px]">
            {undone}
          </p>
        )}
        <Problem text={error} />
      </div>
      {open && (
        <div id={panel} className="border-wiki-line border-t px-3.5 py-3">
          <Details worldSlug={worldSlug} template={template} onClose={() => setOpen(false)} />
        </div>
      )}
    </li>
  );
}

function Details({
  worldSlug,
  template,
  onClose,
}: {
  worldSlug: string;
  template: TemplateSummary;
  onClose: () => void;
}) {
  const [name, setName] = useState(template.name);
  const [kind, setKind] = useState(template.kind);
  const [description, setDescription] = useState(template.description);
  const [isDefault, setIsDefault] = useState(template.isDefault);
  const { error, pending, run } = useAction();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(
      () =>
        updateTemplate({
          worldSlug,
          templateId: template.id,
          name,
          kind,
          description,
          isDefault: kind !== "other" && isDefault,
        }),
      onClose,
    );
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-[1fr_12rem]">
        <label className="flex min-w-0 flex-col gap-1">
          <span className="text-wiki-muted text-[12.5px] font-semibold">{t.name}</span>
          <input
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={settingsInput}
          />
        </label>
        <KindSelect value={kind} onChange={setKind} />
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-wiki-muted text-[12.5px] font-semibold">{t.description}</span>
        <input
          maxLength={300}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className={settingsInput}
        />
      </label>
      {kind !== "other" && (
        <label className="flex items-center gap-2 text-sm max-md:min-h-11">
          <input
            type="checkbox"
            checked={isDefault}
            onChange={(event) => setIsDefault(event.target.checked)}
          />
          <span>
            {t.isDefault} <span className="text-wiki-muted">{t.isDefaultHint}</span>
          </span>
        </label>
      )}
      <Problem text={error} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="btn btn-sm">
          {t.cancel}
        </button>
        <button type="submit" disabled={pending} className="btn btn-sm btn-primary">
          {pending ? t.saving : t.save}
        </button>
      </div>
    </form>
  );
}

function NewTemplate({ worldSlug }: { worldSlug: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<TemplateKind>("place");
  const { error, pending, run } = useAction();
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-sm self-start max-md:hidden"
      >
        <PlusIcon size={14} /> {t.create}
      </button>
    );
  }
  return (
    <form
      aria-label={t.create}
      onSubmit={(event) => {
        event.preventDefault();
        run(() => createTemplate({ worldSlug, name, kind }));
      }}
      className={`${settingsRow} flex flex-wrap items-end gap-3 px-3.5 py-3`}
    >
      <label className="flex min-w-[min(12rem,100%)] flex-1 flex-col gap-1">
        <span className="text-wiki-muted text-[12.5px] font-semibold">{t.name}</span>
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
      <span className="flex gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn btn-sm">
          {t.cancel}
        </button>
        <button type="submit" disabled={pending} className="btn btn-sm btn-primary">
          {pending ? t.saving : t.createSubmit}
        </button>
      </span>
      <Problem text={error} />
    </form>
  );
}
