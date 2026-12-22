"use client";

import { ArrowDownIcon } from "@/components/icons/arrow-down";
import { ArrowUpIcon } from "@/components/icons/arrow-up";
import { DotsSixVerticalIcon } from "@/components/icons/dots-six-vertical";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { type DragEvent, useMemo, useRef, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { uniqueKey } from "@/lib/sheet/sheet";
import {
  IDENTITY_MODULE,
  ABILITIES_MODULE,
  MINIS_MODULE,
  OBJECTS_MODULE,
  resourceDisplays,
  type ResourceDisplay,
  type SheetDefinition,
  type SheetFieldDefinition,
  sheetFieldKinds,
  type SheetModuleDefinition,
  type SheetModuleGroup,
  sheetModuleGroups,
  type StatusEffect,
} from "@/lib/sheets/definition";
import { definitionEffectTargets } from "@/lib/sheets/effects";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import { ITEM_OPTION_COLORS, type ItemOptionColor, optionColor } from "@/lib/sheets/option-colors";
import { parseNumberInput } from "@/lib/sheets/variables";
import { TemplateStatusEffects } from "@/components/character-sheet/effects/status-effects";
import { saveSheetTemplate } from "@/server/actions/sheet-templates";
import type { SheetTemplate } from "@/server/queries/sheets";
import { CopyModule } from "./copy-module";
import {
  addField,
  addAbilitiesModule,
  addObjectsModule,
  setAbilityCategories,
  withNegative,
  type FieldPlace,
  issuesOf,
  moveField,
  moveModule,
  removeField,
  setItemOptionColor,
  toggleGradedType,
  setItemOptions,
  setStatusEffects,
  type TemplateFieldKind,
  withCoinValue,
  withFieldKind,
} from "./template-draft";
import { type TemplateChange, templateChange } from "./template-use";

// El editor de un molde. Guardarlo no cambia ninguna ficha: se aplica aparte. La clave y el tipo de
// un campo ya guardado no se cambian: las fichas que lo usan dependen de ellos.

/** El color de cada tipo y rareza: uno de los 8 del tema, o ninguno. */
function ItemColors({
  draft,
  change,
}: {
  draft: SheetDefinition;
  change: (next: SheetDefinition) => void;
}) {
  const t = es.sheets.templates;
  const names = [
    ...new Set([...(draft.itemOptions?.types ?? []), ...(draft.itemOptions?.rarities ?? [])]),
  ];
  if (names.length === 0) return null;
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-sm font-semibold">{t.itemColors}</legend>
      <p className="text-wiki-muted text-xs">{t.itemColorsHint}</p>
      <ul className="grid gap-1 sm:grid-cols-2">
        {names.map((name) => {
          const color = draft.itemOptions?.colors?.[name] ?? "";
          return (
            <li key={name} className="flex items-center gap-2 text-sm">
              <span
                aria-hidden
                className="border-wiki-border size-3 shrink-0 rounded-full border"
                style={{
                  background: optionColor(draft.itemOptions?.colors, name) ?? "transparent",
                }}
              />
              <span className="min-w-0 flex-1 truncate">{name}</span>
              <select
                aria-label={`${t.itemColors}: ${name}`}
                value={color}
                onChange={(event) =>
                  change(
                    setItemOptionColor(
                      draft,
                      name,
                      (event.target.value || null) as ItemOptionColor | null,
                    ),
                  )
                }
                className={input}
              >
                <option value="">{t.itemColorNone}</option>
                {ITEM_OPTION_COLORS.map((id, index) => (
                  <option key={id} value={id}>
                    {t.itemColorN.replace("{n}", String(index + 1))}
                  </option>
                ))}
              </select>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

const input =
  "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm disabled:opacity-60";
const iconButton = "text-wiki-muted hover:text-wiki-text rounded-wiki p-1 disabled:opacity-30";

const fieldKindOptions: TemplateFieldKind[] = [...sheetFieldKinds, "coin"];
const NO_EFFECTS: StatusEffect[] = [];

type Dragging = { type: "module"; index: number } | ({ type: "field" } & FieldPlace);

function DefaultValue({
  field,
  onChange,
}: {
  field: SheetFieldDefinition;
  onChange: (value: Record<string, unknown> | undefined) => void;
}) {
  const t = es.sheets.templates;
  const value = field.default ?? {};
  const set = (key: string, raw: unknown) => {
    const next = { ...value };
    if (raw === undefined) delete next[key];
    else next[key] = raw;
    onChange(Object.keys(next).length > 0 ? next : undefined);
  };
  const number = (key: string, label: string) => (
    <input
      aria-label={`${label}: ${field.label}`}
      placeholder={label}
      inputMode="decimal"
      defaultValue={typeof value[key] === "number" ? String(value[key]) : ""}
      onBlur={(event) => {
        const parsed = parseNumberInput(event.target.value);
        set(key, parsed.ok && parsed.value !== null ? parsed.value : undefined);
      }}
      className={`${input} w-16`}
    />
  );
  switch (field.kind) {
    case "number":
      return number("number", t.defaultValue);
    case "resource":
      return (
        <>
          {number("current", t.defaultCurrent)}
          {number("max", t.defaultMax)}
        </>
      );
    case "training":
      return number("target", t.defaultTarget);
    case "slot":
      return number("capacity", t.slotCapacity);
    case "text":
    case "dice": {
      const key = field.kind === "text" ? "text" : "notation";
      return (
        <input
          aria-label={`${t.defaultValue}: ${field.label}`}
          placeholder={t.defaultValue}
          value={typeof value[key] === "string" ? value[key] : ""}
          onChange={(event) => set(key, event.target.value || undefined)}
          className={`${input} w-24`}
        />
      );
    }
    case "checkbox":
    case "status": {
      const key = field.kind === "checkbox" ? "checked" : "on";
      return (
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={value[key] === true}
            onChange={(event) => set(key, event.target.checked || undefined)}
          />
          {t.defaultOn}
        </label>
      );
    }
  }
}

function AddField({
  moduleLabel,
  onAdd,
}: {
  moduleLabel: string;
  onAdd: (label: string, kind: TemplateFieldKind) => void;
}) {
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<TemplateFieldKind>("number");
  return (
    <div className="flex flex-wrap items-center gap-1">
      <input
        aria-label={es.sheets.templates.newFieldIn(moduleLabel)}
        placeholder={es.sheets.templates.newField}
        value={label}
        onChange={(event) => setLabel(event.target.value)}
        className={input}
      />
      <select
        aria-label={es.sheets.templates.newFieldKind(moduleLabel)}
        value={kind}
        onChange={(event) => setKind(event.target.value as TemplateFieldKind)}
        className={input}
      >
        {fieldKindOptions.map((option) => (
          <option key={option} value={option}>
            {es.sheets.kinds[option]}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={!label.trim()}
        aria-label={es.sheets.addField(moduleLabel)}
        onClick={() => {
          onAdd(label.trim(), kind);
          setLabel("");
        }}
        className="text-wiki-link flex items-center gap-1 text-sm hover:underline disabled:opacity-40"
      >
        <PlusIcon size={12} aria-hidden /> {es.sheets.add}
      </button>
    </div>
  );
}

export function TemplateEditor({
  worldSlug,
  template,
  templates,
  recipe,
  uses,
  saved,
  onSavedChange,
  onClose,
}: {
  worldSlug: string;
  template: SheetTemplate;
  /** Cuántas fichas la usan. */
  uses: number;
  /** Todas las del mundo: de las otras se pueden copiar módulos. */
  templates: SheetTemplate[];
  /** La receta de efectos del mundo. */
  recipe: EffectRecipe;
  /** Se acaba de guardar. Lo recuerda la lista: guardar sube la versión y este editor nace de nuevo. */
  saved: boolean;
  /** Al guardar viaja también qué cambió: la lista pregunta dónde aplicarlo. */
  onSavedChange: (saved: boolean, change?: TemplateChange) => void;
  onClose: () => void;
}) {
  const t = es.sheets.templates;
  const [name, setName] = useState(template.name);
  const [draft, setDraft] = useState<SheetDefinition>(template.definition);
  const [showIssues, setShowIssues] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dragging = useRef<Dragging | null>(null);

  // Lo que ya se guardó: las fichas pueden estar usándolo
  const savedKeys = useMemo(
    () => new Set(template.definition.modules.flatMap((m) => m.fields.map((field) => field.key))),
    [template.definition],
  );
  // Si un campo nuevo repite una clave guardada, el bloqueado es el primero: el otro hay que poder
  // corregirlo
  const firstPlaceOf = useMemo(() => {
    const places = new Map<string, string>();
    draft.modules.forEach((module, moduleIndex) =>
      module.fields.forEach((field, fieldIndex) => {
        if (!places.has(field.key)) places.set(field.key, `${moduleIndex}:${fieldIndex}`);
      }),
    );
    return places;
  }, [draft]);
  const issues = useMemo(() => (showIssues ? issuesOf(draft) : []), [draft, showIssues]);
  // Lo que un efecto puede cambiar, según el borrador (se actualiza al agregar o quitar campos)
  const effectTargets = useMemo(() => definitionEffectTargets(draft), [draft]);
  const listsChanged = useMemo(
    () => templateChange(template.definition, draft).lists,
    [template.definition, draft],
  );
  const problem = (path: string) => {
    const found = issues.filter(
      (issue) => issue.path === path || issue.path.startsWith(`${path}.`),
    );
    return found.length > 0 ? (
      <p role="alert" className="text-wiki-danger w-full text-xs">
        {found.map((issue) => issue.message).join(" ")}
      </p>
    ) : null;
  };

  const change = (next: SheetDefinition) => {
    onSavedChange(false);
    setDraft(next);
  };
  const setModule = (index: number, patch: Partial<SheetModuleDefinition>) =>
    change({
      ...draft,
      modules: draft.modules.map((module, i) => (i === index ? { ...module, ...patch } : module)),
    });
  const setField = (
    moduleIndex: number,
    fieldIndex: number,
    patch: (field: SheetFieldDefinition) => SheetFieldDefinition,
  ) =>
    setModule(moduleIndex, {
      fields: draft.modules[moduleIndex]!.fields.map((field, i) =>
        i === fieldIndex ? patch(field) : field,
      ),
    });

  const onDrop = (event: DragEvent, target: Dragging) => {
    event.preventDefault();
    event.stopPropagation();
    const from = dragging.current;
    dragging.current = null;
    if (!from) return;
    if (from.type === "module" && target.type === "module") {
      change(moveModule(draft, from.index, target.index));
    } else if (from.type === "field" && target.type === "field") {
      change(moveField(draft, from, target));
    }
  };
  const dragProps = (target: Dragging) => ({
    draggable: true,
    onDragStart: (event: DragEvent) => {
      event.stopPropagation();
      dragging.current = target;
    },
    onDragOver: (event: DragEvent) => event.preventDefault(),
    onDrop: (event: DragEvent) => onDrop(event, target),
  });

  const save = () => {
    const found = issuesOf(draft);
    setShowIssues(true);
    onSavedChange(false);
    if (found.length > 0 || !name.trim()) {
      setError(t.fixFirst);
      return;
    }
    setError(null);
    startTransition(async () => {
      const outcome = await saveSheetTemplate({
        worldSlug,
        templateId: template.id,
        name,
        definition: draft,
      });
      if (!outcome.ok) setError(outcome.error);
      else if (outcome.version === template.version) onSavedChange(true);
      else onSavedChange(true, templateChange(template.definition, draft));
    });
  };

  return (
    <div className="border-wiki-border rounded-wiki flex flex-col gap-3 border p-3">
      <label className="flex flex-col gap-1 text-sm">
        {t.name}
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={`${input} max-w-sm`}
        />
        {template.kind === "mini" && (
          <span className="text-wiki-muted text-xs">{t.miniNameSeen}</span>
        )}
      </label>

      {issues.some((issue) => issue.path === "modules") && (
        <p role="alert" className="text-wiki-danger text-sm">
          {issues.find((issue) => issue.path === "modules")?.message}
        </p>
      )}

      {draft.modules.map((module, moduleIndex) => {
        const isIdentity = module.key === IDENTITY_MODULE;
        const isObjects = module.key === OBJECTS_MODULE;
        const isAbilities = module.key === ABILITIES_MODULE;
        const isMinis = module.key === MINIS_MODULE;
        return (
          <section
            key={module.key}
            aria-label={t.moduleNamed(module.label)}
            {...dragProps({ type: "module", index: moduleIndex })}
            className="border-wiki-border rounded-wiki flex flex-col gap-2 border p-2"
          >
            <div className="flex flex-wrap items-center gap-2">
              <DotsSixVerticalIcon size={14} aria-hidden className="text-wiki-muted cursor-grab" />
              <input
                aria-label={t.moduleName}
                value={module.label}
                onChange={(event) => setModule(moduleIndex, { label: event.target.value })}
                className={`${input} font-semibold`}
              />
              <select
                aria-label={t.moduleGroup(module.label)}
                disabled={isObjects || isAbilities || isMinis}
                value={module.group}
                onChange={(event) =>
                  setModule(moduleIndex, { group: event.target.value as SheetModuleGroup })
                }
                className={input}
              >
                {sheetModuleGroups
                  .filter((group) => group !== "minifichas" || isMinis)
                  .map((group) => (
                    <option key={group} value={group}>
                      {t.groups[group]}
                    </option>
                  ))}
              </select>
              <label className="flex items-center gap-1 text-xs">
                <input
                  type="checkbox"
                  disabled={isIdentity}
                  checked={module.enabled !== false}
                  onChange={(event) => setModule(moduleIndex, { enabled: event.target.checked })}
                />
                {t.enabled}
              </label>
              <label className="flex items-center gap-1 text-xs">
                <input
                  type="checkbox"
                  checked={module.hud === true}
                  onChange={(event) => setModule(moduleIndex, { hud: event.target.checked })}
                />
                {t.hud}
              </label>
              <label className="flex items-center gap-1 text-xs">
                <input
                  type="checkbox"
                  checked={module.public === true}
                  onChange={(event) => setModule(moduleIndex, { public: event.target.checked })}
                />
                {t.publicAtStart}
              </label>
              <span className="ml-auto flex items-center">
                <button
                  type="button"
                  aria-label={t.moveUp(module.label)}
                  disabled={moduleIndex === 0}
                  onClick={() => change(moveModule(draft, moduleIndex, moduleIndex - 1))}
                  className={iconButton}
                >
                  <ArrowUpIcon size={14} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={t.moveDown(module.label)}
                  disabled={moduleIndex === draft.modules.length - 1}
                  onClick={() => change(moveModule(draft, moduleIndex, moduleIndex + 1))}
                  className={iconButton}
                >
                  <ArrowDownIcon size={14} aria-hidden />
                </button>
                {!isIdentity && (
                  <button
                    type="button"
                    aria-label={es.sheets.remove(module.label)}
                    onClick={() =>
                      change({
                        ...draft,
                        modules: draft.modules.filter((_, i) => i !== moduleIndex),
                      })
                    }
                    className={iconButton}
                  >
                    <TrashIcon size={14} aria-hidden />
                  </button>
                )}
              </span>
            </div>
            {problem(`modules.${moduleIndex}.label`)}
            {problem(`modules.${moduleIndex}.key`)}

            {isObjects && <p className="text-wiki-muted text-xs">{t.objectsHint}</p>}
            {isAbilities && <p className="text-wiki-muted text-xs">{t.abilitiesHint}</p>}
            {isMinis && <p className="text-wiki-muted text-xs">{t.minisHint}</p>}
            {module.fields.map((field, fieldIndex) => {
              const place = `${moduleIndex}:${fieldIndex}`;
              const locked = savedKeys.has(field.key) && firstPlaceOf.get(field.key) === place;
              const path = `modules.${moduleIndex}.fields.${fieldIndex}`;
              const isCoin = field.config?.coin_value !== undefined;
              return (
                <div
                  // Por posición: la clave se edita acá mismo, y cambiarla no debe perder el foco
                  key={fieldIndex}
                  {...dragProps({ type: "field", module: moduleIndex, field: fieldIndex })}
                  className="border-wiki-border flex flex-wrap items-center gap-1 border-t pt-1"
                >
                  <DotsSixVerticalIcon
                    size={12}
                    aria-hidden
                    className="text-wiki-muted cursor-grab"
                  />
                  <input
                    aria-label={t.fieldLabel(field.label)}
                    value={field.label}
                    onChange={(event) => {
                      const label = event.target.value;
                      setField(moduleIndex, fieldIndex, (old) => ({ ...old, label }));
                    }}
                    className={`${input} w-32`}
                  />
                  <input
                    aria-label={t.fieldKey(field.label)}
                    title={locked ? t.lockedHint : undefined}
                    disabled={locked}
                    value={field.key}
                    onChange={(event) => {
                      const key = event.target.value;
                      setField(moduleIndex, fieldIndex, (old) => ({ ...old, key }));
                    }}
                    className={`${input} w-28 font-mono text-xs`}
                  />
                  <select
                    aria-label={t.fieldKind(field.label)}
                    title={locked ? t.lockedHint : undefined}
                    disabled={locked}
                    value={isCoin ? "coin" : field.kind}
                    onChange={(event) => {
                      const kind = event.target.value as TemplateFieldKind;
                      setField(moduleIndex, fieldIndex, (old) => withFieldKind(old, kind));
                    }}
                    className={input}
                  >
                    {fieldKindOptions.map((option) => (
                      <option key={option} value={option}>
                        {es.sheets.kinds[option]}
                      </option>
                    ))}
                  </select>
                  {field.kind === "resource" && (
                    <select
                      aria-label={es.sheets.resourceDisplay}
                      value={field.config?.display ?? "bar"}
                      onChange={(event) => {
                        const display = event.target.value as ResourceDisplay;
                        setField(moduleIndex, fieldIndex, (old) => ({
                          ...old,
                          config: { ...old.config, display },
                        }));
                      }}
                      className={input}
                    >
                      {resourceDisplays.map((option) => (
                        <option key={option} value={option}>
                          {es.sheets.displays[option]}
                        </option>
                      ))}
                    </select>
                  )}
                  {field.kind === "resource" && (
                    <label className="flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        aria-label={`${t.negativeResource}: ${field.label}`}
                        checked={field.config?.negative === true}
                        onChange={(event) =>
                          setField(moduleIndex, fieldIndex, (old) =>
                            withNegative(old, event.target.checked),
                          )
                        }
                      />
                      {t.negativeResource}
                    </label>
                  )}
                  <DefaultValue
                    key={field.key}
                    field={field}
                    onChange={(value) =>
                      setField(moduleIndex, fieldIndex, (old) => {
                        const next = { ...old };
                        delete next.default;
                        return value ? { ...next, default: value } : next;
                      })
                    }
                  />
                  {isCoin && (
                    <input
                      // Las filas van por posición: sin esto, al mover una se vería el valor de otra
                      key={field.key}
                      aria-label={t.coinValue(field.label)}
                      title={t.coinValueHint}
                      placeholder={t.coinValueHint}
                      inputMode="numeric"
                      defaultValue={String(field.config?.coin_value ?? 1)}
                      onBlur={(event) => {
                        const parsed = parseNumberInput(event.target.value);
                        if (parsed.ok && parsed.value !== null) {
                          const coinValue = parsed.value;
                          setField(moduleIndex, fieldIndex, (old) => withCoinValue(old, coinValue));
                        } else {
                          event.target.value = String(field.config?.coin_value ?? 1);
                        }
                      }}
                      className={`${input} w-24`}
                    />
                  )}
                  {!isCoin && (field.kind === "number" || field.kind === "resource") && (
                    <input
                      aria-label={t.fieldFormula(field.label)}
                      placeholder={es.sheets.formula}
                      value={field.formula ?? ""}
                      onChange={(event) => {
                        const formula = event.target.value;
                        setField(moduleIndex, fieldIndex, (old) => {
                          const next = { ...old };
                          delete next.formula;
                          return formula ? { ...next, formula } : next;
                        });
                      }}
                      className={`${input} w-32 font-mono text-xs`}
                    />
                  )}
                  <label className="flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={field.hidden === true}
                      onChange={(event) => {
                        const hidden = event.target.checked;
                        setField(moduleIndex, fieldIndex, (old) => ({ ...old, hidden }));
                      }}
                    />
                    {t.hiddenAtStart}
                  </label>
                  <button
                    type="button"
                    aria-label={es.sheets.remove(field.label)}
                    onClick={() => change(removeField(draft, moduleIndex, fieldIndex))}
                    className={`${iconButton} ml-auto`}
                  >
                    <TrashIcon size={12} aria-hidden />
                  </button>
                  {field.kind === "status" && (
                    <TemplateStatusEffects
                      effects={field.config?.effects ?? NO_EFFECTS}
                      targets={effectTargets}
                      recipe={recipe}
                      onChange={(effects) =>
                        change(setStatusEffects(draft, moduleIndex, fieldIndex, effects))
                      }
                    />
                  )}
                  {problem(path)}
                </div>
              );
            })}
            {!isObjects && !isAbilities && !isMinis && (
              <AddField
                moduleLabel={module.label}
                onAdd={(label, kind) => change(addField(draft, moduleIndex, label, kind))}
              />
            )}
          </section>
        );
      })}

      <button
        type="button"
        onClick={() =>
          change({
            ...draft,
            modules: [
              ...draft.modules,
              {
                key: uniqueKey(
                  t.newModule,
                  draft.modules.map((module) => module.key),
                ),
                label: t.newModule,
                group: "stats",
                fields: [],
              },
            ],
          })
        }
        className="text-wiki-link flex items-center gap-1 self-start text-sm hover:underline"
      >
        <PlusIcon size={14} aria-hidden /> {t.addModule}
      </button>
      {!draft.modules.some((module) => module.key === OBJECTS_MODULE) && (
        <button
          type="button"
          onClick={() => change(addObjectsModule(draft))}
          className="text-wiki-link flex items-center gap-1 self-start text-sm hover:underline"
        >
          <PlusIcon size={14} aria-hidden /> {t.addObjects}
        </button>
      )}

      {!draft.modules.some((module) => module.key === ABILITIES_MODULE) && (
        <button
          type="button"
          onClick={() => change(addAbilitiesModule(draft))}
          className="text-wiki-link flex items-center gap-1 self-start text-sm hover:underline"
        >
          <PlusIcon size={14} aria-hidden /> {t.addAbilities}
        </button>
      )}
      <CopyModule draft={draft} template={template} templates={templates} onCopy={change} />

      <section aria-label={t.abilityCategories} className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">{t.abilityCategories}</h3>
        <p className="text-wiki-muted text-xs">{t.abilityCategoriesHint}</p>
        <textarea
          aria-label={t.abilityCategories}
          rows={4}
          defaultValue={(draft.abilityOptions?.categories ?? []).join("\n")}
          onBlur={(event) => change(setAbilityCategories(draft, event.target.value.split("\n")))}
          className={`${input} resize-y`}
        />
        {problem("abilityOptions")}
      </section>

      <section aria-label={t.itemLists} className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">{t.itemLists}</h3>
        <p className="text-wiki-muted text-xs">{t.itemListsHint}</p>
        <div className="grid gap-2 pane-sm:grid-cols-2">
          {(["types", "rarities"] as const).map((list) => (
            <label key={list} className="flex flex-col gap-0.5 text-sm">
              {list === "types" ? t.itemTypes : t.itemRarities}
              <textarea
                aria-label={list === "types" ? t.itemTypes : t.itemRarities}
                rows={5}
                defaultValue={(draft.itemOptions?.[list] ?? []).join("\n")}
                onBlur={(event) =>
                  change(
                    setItemOptions(draft, {
                      types: draft.itemOptions?.types ?? [],
                      rarities: draft.itemOptions?.rarities ?? [],
                      [list]: event.target.value.split("\n"),
                    }),
                  )
                }
                className={`${input} resize-y`}
              />
            </label>
          ))}
        </div>
        {(draft.itemOptions?.types ?? []).length > 0 && (
          <fieldset className="flex flex-col gap-1 text-sm">
            <legend>{t.gradedTypes}</legend>
            <p className="text-wiki-muted text-xs">{t.gradedTypesHint}</p>
            <div className="flex flex-wrap gap-x-4">
              {(draft.itemOptions?.types ?? []).map((type) => (
                <label key={type} className="flex items-center gap-1.5 pointer-coarse:min-h-11">
                  <input
                    type="checkbox"
                    checked={draft.itemOptions?.graded?.includes(type) ?? false}
                    onChange={() => change(toggleGradedType(draft, type))}
                  />
                  {type}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <ItemColors draft={draft} change={change} />
        {problem("itemOptions")}
      </section>

      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      {uses > 0 && listsChanged && <p className="text-wiki-warning text-sm">{t.liveLists(uses)}</p>}
      {saved && (
        <p role="status" className="text-wiki-muted text-sm">
          {template.kind === "mini" ? t.savedHintMini : t.savedHint}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={save}
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-sm font-semibold disabled:opacity-60"
        >
          {t.saveTemplate}
        </button>
        <button type="button" onClick={onClose} className="text-wiki-muted text-sm hover:underline">
          {t.closeEditor}
        </button>
      </div>
    </div>
  );
}
