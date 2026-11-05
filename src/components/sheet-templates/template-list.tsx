"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  createSheetTemplate,
  deleteSheetTemplate,
  setDefaultSheetTemplate,
  type TemplateOutcome,
} from "@/server/actions/sheet-templates";
import type { SheetTemplate, WorldSheetItem } from "@/server/queries/sheets";
import { ApplyTemplateDialog } from "./apply-template-dialog";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import { TemplateEditor } from "./template-editor";

/** Los moldes de ficha del mundo, en Ajustes. */
export function TemplateList({
  worldSlug,
  templates,
  sheets,
  recipe,
}: {
  worldSlug: string;
  templates: SheetTemplate[];
  sheets: WorldSheetItem[];
  /** La receta de efectos del mundo: los tipos de efecto que se pueden elegir. */
  recipe: EffectRecipe;
}) {
  const t = es.sheets.templates;
  const router = useRouter();
  const [open, setOpen] = useState<{ id: string; panel: "edit" | "apply" } | null>(null);
  const [newName, setNewName] = useState("");
  const [base, setBase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (task: () => Promise<TemplateOutcome>) =>
    startTransition(async () => {
      setError(null);
      const outcome = await task();
      if (outcome.ok) router.refresh();
      else setError(outcome.error);
    });
  const close = () => {
    setOpen(null);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-wiki-muted text-sm">{t.intro}</p>
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {templates.map((template) => (
          <li key={template.id} aria-label={template.name} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="font-semibold">{template.name}</span>
              <span className="text-wiki-muted text-xs">{t.version(template.version)}</span>
              {template.isDefault && (
                <span className="border-wiki-border rounded-full border px-2 text-xs">
                  {t.isDefault}
                </span>
              )}
              <button
                type="button"
                aria-label={t.editNamed(template.name)}
                onClick={() => setOpen({ id: template.id, panel: "edit" })}
                className="text-wiki-link hover:underline"
              >
                {t.edit}
              </button>
              <button
                type="button"
                aria-label={t.applyNamed(template.name)}
                onClick={() => setOpen({ id: template.id, panel: "apply" })}
                className="text-wiki-link hover:underline"
              >
                {t.apply}
              </button>
              {!template.isDefault && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    run(() => setDefaultSheetTemplate({ worldSlug, templateId: template.id }))
                  }
                  className="text-wiki-link hover:underline"
                >
                  {t.makeDefault}
                </button>
              )}
              {!template.isDefault && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    if (window.confirm(t.confirmDelete(template.name))) {
                      run(() => deleteSheetTemplate({ worldSlug, templateId: template.id }));
                    }
                  }}
                  className="text-wiki-danger hover:underline"
                >
                  {es.sheets.remove(template.name)}
                </button>
              )}
            </div>
            {open?.id === template.id && open.panel === "edit" && (
              <TemplateEditor
                key={`${template.id}:${template.version}`}
                worldSlug={worldSlug}
                template={template}
                recipe={recipe}
                onClose={close}
              />
            )}
            {open?.id === template.id && open.panel === "apply" && (
              <ApplyTemplateDialog
                worldSlug={worldSlug}
                templateId={template.id}
                templateName={template.name}
                sheets={sheets.filter((sheet) => sheet.templateId === template.id)}
                onClose={close}
              />
            )}
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-center gap-2 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          if (!newName.trim()) return;
          run(() =>
            createSheetTemplate({
              worldSlug,
              name: newName,
              ...(base ? { fromTemplate: base } : {}),
            }),
          );
          setNewName("");
        }}
      >
        <input
          aria-label={t.newTemplateName}
          placeholder={t.newTemplateName}
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          className="border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1"
        />
        <select
          aria-label={t.newTemplateBase}
          value={base}
          onChange={(event) => setBase(event.target.value)}
          className="border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1"
        >
          <option value="">{t.emptyBase}</option>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {t.copyOf(template.name)}
            </option>
          ))}
        </select>
        <button type="submit" disabled={pending} className="text-wiki-link hover:underline">
          {t.create}
        </button>
      </form>
    </div>
  );
}
