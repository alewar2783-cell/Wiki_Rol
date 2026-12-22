"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { PlusIcon } from "@/components/icons/plus";
import { RowText, settingsInput, settingsRow, settingsSelect } from "@/components/settings/parts";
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
import { TemplateFileTools } from "@/components/template-files/template-file-tools";
import { TemplateEditor } from "./template-editor";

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
      className="flex flex-wrap items-center gap-2 text-sm [&>input]:min-w-[min(12rem,100%)] [&>input]:flex-1"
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
        className={settingsInput}
      />
      <select
        aria-label={isMini ? `${t.newTemplateBase} (${t.minis})` : t.newTemplateBase}
        value={chosen}
        onChange={(event) => setBase(event.target.value)}
        className={`${settingsSelect} w-44`}
      >
        {!isMini && <option value="">{t.emptyBase}</option>}
        {bases.map((template) => (
          <option key={template.id} value={template.id}>
            {t.copyOf(template.name)}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className="btn btn-sm">
        <PlusIcon size={14} />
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
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const show = (next: typeof open) => {
    setSaved(false);
    setOpen(next);
  };
  const run = (task: () => Promise<TemplateOutcome>) =>
    startTransition(async () => {
      setError(null);
      const outcome = await task();
      if (outcome.ok) router.refresh();
      else setError(outcome.error);
    });
  const close = () => {
    show(null);
    router.refresh();
  };

  const characters = templates.filter((template) => template.kind === "character");
  const minis = templates.filter((template) => template.kind === "mini");

  const row = (template: SheetTemplate) => {
    const isMini = template.kind === "mini";
    return (
      <li
        key={template.id}
        aria-label={template.name}
        className={`${settingsRow} flex flex-col gap-2 px-3.5 py-2`}
      >
        <div className="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
          <RowText
            tight
            icon={IdentificationCardIcon}
            title={template.name}
            hint={`${template.isDefault ? `${t.isDefault} · ` : ""}${t.version(template.version)}`}
          />
          {/* En el celular: el nombre y «Editar» arriba; lo demás, en su propio renglón */}
          <span className="ml-auto flex flex-wrap items-center justify-end gap-1.5 max-md:order-last max-md:basis-full empty:hidden">
            {!isMini && (
              <button
                type="button"
                aria-label={t.applyNamed(template.name)}
                onClick={() => show({ id: template.id, panel: "apply" })}
                className="btn btn-sm btn-quiet"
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
                className="btn btn-sm btn-quiet"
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
                aria-label={es.sheets.remove(template.name)}
                className="btn btn-sm btn-quiet text-wiki-danger"
              >
                {t.remove}
              </button>
            )}
          </span>
          <button
            type="button"
            aria-label={t.editNamed(template.name)}
            onClick={() => show({ id: template.id, panel: "edit" })}
            className="btn btn-sm"
          >
            {t.edit}
          </button>
        </div>
        {open?.id === template.id && open.panel === "edit" && (
          <TemplateEditor
            key={`${template.id}:${template.version}`}
            worldSlug={worldSlug}
            template={template}
            recipe={recipe}
            saved={saved}
            onSavedChange={setSaved}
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
      <p className="text-wiki-muted text-[12.5px]">{t.intro}</p>
      <TemplateFileTools worldSlug={worldSlug} templates={templates} />
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      <section aria-label={t.characters} className="flex flex-col gap-2">
        <h5 className="text-wiki-soft text-[13px] font-semibold">{t.characters}</h5>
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
        <h5 className="text-wiki-soft text-[13px] font-semibold">{t.minis}</h5>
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
