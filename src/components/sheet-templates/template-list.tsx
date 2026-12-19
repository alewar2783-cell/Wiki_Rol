"use client";

import { useRouter } from "@/components/panels/panel-context";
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

const field = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1";

/** «Nombre + Empezar desde + Crear»: un molde nuevo parte de otro del mismo tipo (el de personaje, también en blanco). */
function NewTemplateForm({
  kind,
  bases,
  pending,
  onCreate,
}: {
  kind: "character" | "mini";
  bases: SheetTemplate[];
  pending: boolean;
  onCreate: (name: string, base: string) => void;
}) {
  const t = es.sheets.templates;
  const [name, setName] = useState("");
  const [base, setBase] = useState("");
  const isMini = kind === "mini";
  const chosen = base || (isMini ? (bases[0]?.id ?? "") : "");
  return (
    <form
      aria-label={isMini ? t.createMini : t.create}
      className="flex flex-wrap items-center gap-2 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim() || (isMini && !chosen)) return;
        onCreate(name, chosen);
        setName("");
      }}
    >
      <input
        aria-label={isMini ? t.newMiniName : t.newTemplateName}
        placeholder={isMini ? t.newMiniName : t.newTemplateName}
        value={name}
        onChange={(event) => setName(event.target.value)}
        className={field}
      />
      <select
        aria-label={isMini ? `${t.newTemplateBase} (${t.minis})` : t.newTemplateBase}
        value={chosen}
        onChange={(event) => setBase(event.target.value)}
        className={field}
      >
        {!isMini && <option value="">{t.emptyBase}</option>}
        {bases.map((template) => (
          <option key={template.id} value={template.id}>
            {t.copyOf(template.name)}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className="text-wiki-link hover:underline">
        {isMini ? t.createMini : t.create}
      </button>
    </form>
  );
}

/** Los moldes de ficha del mundo, en Ajustes: los de personaje y, aparte, los de mini-ficha. */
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

  const characters = templates.filter((template) => template.kind === "character");
  const minis = templates.filter((template) => template.kind === "mini");

  const row = (template: SheetTemplate) => {
    const isMini = template.kind === "mini";
    return (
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
          {!isMini && (
            <button
              type="button"
              aria-label={t.applyNamed(template.name)}
              onClick={() => setOpen({ id: template.id, panel: "apply" })}
              className="text-wiki-link hover:underline"
            >
              {t.apply}
            </button>
          )}
          {!isMini && !template.isDefault && (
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
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-wiki-muted text-sm">{t.intro}</p>
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      <section aria-label={t.characters} className="flex flex-col gap-2">
        <h3 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
          {t.characters}
        </h3>
        <ul className="flex flex-col gap-2">{characters.map(row)}</ul>
        <NewTemplateForm
          kind="character"
          bases={characters}
          pending={pending}
          onCreate={(name, base) =>
            run(() =>
              createSheetTemplate({ worldSlug, name, ...(base ? { fromTemplate: base } : {}) }),
            )
          }
        />
      </section>
      <section aria-label={t.minis} className="flex flex-col gap-2">
        <h3 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">{t.minis}</h3>
        <p className="text-wiki-muted text-xs">{t.minisIntro}</p>
        <ul className="flex flex-col gap-2">{minis.map(row)}</ul>
        <NewTemplateForm
          kind="mini"
          bases={minis}
          pending={pending}
          onCreate={(name, base) =>
            run(() => createSheetTemplate({ worldSlug, name, fromTemplate: base, kind: "mini" }))
          }
        />
      </section>
    </div>
  );
}
