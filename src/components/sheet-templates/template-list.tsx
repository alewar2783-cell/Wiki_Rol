"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { CopyIcon } from "@/components/icons/copy";
import { DotsThreeIcon } from "@/components/icons/dots-three";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { PlusIcon } from "@/components/icons/plus";
import { StarIcon } from "@/components/icons/star";
import { TrashIcon } from "@/components/icons/trash";
import {
  Chip,
  RowText,
  settingsInput,
  settingsRow,
  settingsSelect,
} from "@/components/settings/parts";
import { Menu, MenuOption } from "@/components/shell/ui";
import { es } from "@/i18n/es";
import {
  createSheetTemplate,
  deleteSheetTemplate,
  setDefaultSheetTemplate,
  type TemplateOutcome,
} from "@/server/actions/sheet-templates";
import type { SheetTemplate, WorldSheetItem } from "@/server/queries/sheets";
import { ApplyTemplateDialog } from "./apply-template-dialog";
import { AskApplyDialog } from "./ask-apply-dialog";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import { TemplateFileTools } from "@/components/template-files/template-file-tools";
import { TemplateEditor } from "./template-editor";
import { copyName, matchesName, templateSize } from "./template-use";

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

const cards = "grid grid-cols-1 gap-2 @lg/panel:grid-cols-2";

/** Los moldes de ficha del mundo, en Ajustes: los de personaje y, aparte, los de mini-ficha. */
export function TemplateList({
  worldSlug,
  templates,
  sheets,
  miniUse,
  livePlaythroughs,
  recipe,
  query = "",
}: {
  worldSlug: string;
  templates: SheetTemplate[];
  sheets: WorldSheetItem[];
  /** Cuántas mini-fichas salieron de cada plantilla de mini-ficha. */
  miniUse: Record<string, number>;
  /** Las partidas con una sesión abierta. */
  livePlaythroughs: string[];
  /** La receta de efectos del mundo: los tipos de efecto que se pueden elegir. */
  recipe: EffectRecipe;
  /** Lo escrito en el buscador. */
  query?: string;
}) {
  const t = es.sheets.templates;
  const router = useRouter();
  const [open, setOpen] = useState<{ id: string; panel: "edit" | "apply" } | null>(null);
  const [saved, setSaved] = useState(false);
  // El cartel de «¿Dónde lo aplico?» vive acá y no en el editor: guardar sube la versión y el editor nace de nuevo
  const [asking, setAsking] = useState<{ id: string; listsChanged: boolean } | null>(null);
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

  const sheetsOf = (id: string) => sheets.filter((sheet) => sheet.templateId === id);
  const usesOf = (template: SheetTemplate) =>
    template.kind === "mini" ? (miniUse[template.id] ?? 0) : sheetsOf(template.id).length;
  const characters = templates.filter((template) => template.kind === "character");
  const minis = templates.filter((template) => template.kind === "mini");
  // La que está abierta no se esconde: puede tener cambios sin guardar
  const shown = (list: SheetTemplate[]) =>
    list.filter((template) => template.id === open?.id || matchesName(template.name, query));
  const searching = query.trim() !== "";
  const shownCharacters = shown(characters);
  const shownMinis = shown(minis);

  const askedTemplate = asking && templates.find((template) => template.id === asking.id);
  const stopAsking = () => {
    const id = asking?.id;
    setAsking(null);
    // «Guardar» ya no es el mismo botón: el foco vuelve a la tarjeta de la plantilla
    if (id) document.getElementById(`editar-plantilla-${id}`)?.focus({ preventScroll: true });
  };

  const card = (template: SheetTemplate) => {
    const isMini = template.kind === "mini";
    const isOpen = open?.id === template.id;
    const uses = usesOf(template);
    const outdated = sheetsOf(template.id).filter((sheet) => sheet.outdated).length;
    const size = templateSize(template.definition);
    return (
      <li
        key={template.id}
        aria-label={template.name}
        className={`${settingsRow} flex min-w-0 flex-col gap-2 px-3.5 py-2.5 ${isOpen ? "col-span-full" : ""}`}
      >
        <RowText
          icon={IdentificationCardIcon}
          title={template.name}
          hint={
            <>
              <span className="block">{isMini ? t.sheetOfMini : t.sheetOfCharacter}</span>
              <span className="block">{t.size(size.modules, size.fields)}</span>
            </>
          }
        />
        <div className="text-wiki-muted flex flex-wrap items-center gap-1.5 text-[12.5px]">
          {template.isDefault && <Chip>{t.isDefault}</Chip>}
          <span>{t.inUse(uses)}</span>
          {outdated > 0 && (
            <span className="text-wiki-warning font-semibold">{t.outdatedCount(outdated)}</span>
          )}
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            id={`editar-plantilla-${template.id}`}
            aria-label={t.editNamed(template.name)}
            onClick={() => show({ id: template.id, panel: "edit" })}
            className="btn btn-sm"
          >
            {t.edit}
          </button>
          {!isMini && uses > 0 && (
            <button
              type="button"
              aria-label={t.applyNamed(template.name)}
              onClick={() => show({ id: template.id, panel: "apply" })}
              className="btn btn-sm btn-quiet"
            >
              {t.apply}
            </button>
          )}
          <span className="ml-auto">
            <Menu
              align="right"
              width="min-w-48"
              label={t.moreFor(template.name)}
              triggerClass="btn btn-sm btn-quiet"
              trigger={<DotsThreeIcon size={18} />}
            >
              <MenuOption
                icon={CopyIcon}
                disabled={pending}
                onClick={() =>
                  run(() =>
                    createSheetTemplate({
                      worldSlug,
                      name: copyName(
                        template.name,
                        templates.map((one) => one.name),
                      ),
                      fromTemplate: template.id,
                      kind: template.kind,
                    }),
                  )
                }
              >
                {t.duplicate}
              </MenuOption>
              {!isMini && !template.isDefault && (
                <MenuOption
                  icon={StarIcon}
                  disabled={pending}
                  onClick={() =>
                    run(() => setDefaultSheetTemplate({ worldSlug, templateId: template.id }))
                  }
                >
                  {t.makeDefault}
                </MenuOption>
              )}
              {!template.isDefault && (
                <MenuOption
                  icon={TrashIcon}
                  disabled={pending}
                  onClick={() => {
                    if (window.confirm(t.confirmDelete(template.name, uses))) {
                      run(() => deleteSheetTemplate({ worldSlug, templateId: template.id }));
                    }
                  }}
                >
                  {t.remove}
                </MenuOption>
              )}
            </Menu>
          </span>
        </div>
        {isOpen && open.panel === "edit" && (
          <TemplateEditor
            key={`${template.id}:${template.version}`}
            worldSlug={worldSlug}
            template={template}
            templates={templates}
            recipe={recipe}
            uses={uses}
            saved={saved}
            onSavedChange={(now, change) => {
              setSaved(now);
              // Solo si hay a quién preguntarle: una mini-ficha no admite «Aplicar», y las listas ya cambiaron solas
              if (now && change?.modules && !isMini && uses > 0) {
                setAsking({ id: template.id, listsChanged: change.lists });
              }
            }}
            onClose={close}
          />
        )}
        {isOpen && open.panel === "apply" && (
          <ApplyTemplateDialog
            worldSlug={worldSlug}
            templateId={template.id}
            templateName={template.name}
            sheets={sheetsOf(template.id)}
            livePlaythroughs={livePlaythroughs}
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
      {asking && askedTemplate && (
        <AskApplyDialog
          worldSlug={worldSlug}
          templateId={askedTemplate.id}
          templateName={askedTemplate.name}
          sheets={sheetsOf(askedTemplate.id)}
          livePlaythroughs={livePlaythroughs}
          listsChanged={asking.listsChanged}
          onApplied={() => setSaved(false)}
          onClose={stopAsking}
        />
      )}
      {searching && shownCharacters.length + shownMinis.length === 0 && (
        <p className="text-wiki-muted text-sm">{t.noMatch}</p>
      )}
      <section
        aria-label={t.characters}
        hidden={searching && shownCharacters.length === 0}
        className="flex flex-col gap-2"
      >
        <h5 className="text-wiki-soft text-[13px] font-semibold">{t.characters}</h5>
        <ul className={cards}>{shownCharacters.map(card)}</ul>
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
      <section
        aria-label={t.minis}
        hidden={searching && shownMinis.length === 0}
        className="flex flex-col gap-2"
      >
        <h5 className="text-wiki-soft text-[13px] font-semibold">{t.minis}</h5>
        <p className="text-wiki-muted text-xs">{t.minisIntro}</p>
        <ul className={cards}>{shownMinis.map(card)}</ul>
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
