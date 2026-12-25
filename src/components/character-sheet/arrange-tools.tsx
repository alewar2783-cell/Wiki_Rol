"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import { fieldChangesText } from "@/i18n/field-changes";
import {
  type Arrangement,
  chooseField,
  chooseModule,
  type ConvertibleKind,
  type ModuleVariant,
  type ModuleView,
  moduleViews,
  moveInOrder,
  viewOfVariant,
} from "@/lib/sheets/arrangement";
import type { SheetField, SheetModule } from "@/lib/sheets/variables";
import { Segmented } from "./fold-section";
import { sheetCard } from "./look";
import { SortHandle } from "./sortable";

// Los controles de «Editar» para acomodar la ficha: cómo se ve cada módulo, subir, bajar, sacar de la
// vista (y volver a mostrar), mover un campo a otro módulo y cambiar su tipo.

type Change = (edit: (current: Arrangement) => Arrangement) => void;

const small =
  "bg-wiki-control border-wiki-glass-line hover:bg-wiki-hover rounded-wiki min-h-7 border px-2 text-xs font-semibold disabled:opacity-40 pointer-coarse:min-h-11 pointer-coarse:min-w-11";

export function ModuleTools({
  module,
  arrangement,
  siblings,
  variant,
  change,
}: {
  module: SheetModule;
  arrangement: Arrangement;
  /** Los ids de los módulos que se ven junto a este, en orden. */
  siblings: string[];
  /** La forma con la que se dibuja si no se elige otra. */
  variant: ModuleVariant;
  change: Change;
}) {
  const t = es.sheets.arrange;
  const [renaming, setRenaming] = useState<string | null>(null);
  const index = siblings.indexOf(module.id);
  const fallback = viewOfVariant(variant);
  const move = (step: 1 | -1) =>
    change((current) => ({
      ...current,
      moduleOrder: moveInOrder(current.moduleOrder, siblings, module.id, step),
    }));
  return (
    <div
      role="group"
      aria-label={t.tools(module.label)}
      className="flex flex-wrap items-center gap-1"
    >
      <SortHandle kind="module" id={module.id} label={module.label} />
      <Segmented<ModuleView>
        small
        label={t.viewAs(module.label)}
        value={arrangement.modules[module.id]?.view ?? fallback}
        options={moduleViews.map((view) => ({ value: view, label: t.views[view] }))}
        onChange={(view) =>
          change((current) =>
            chooseModule(current, module.id, { view: view === fallback ? undefined : view }),
          )
        }
      />
      <button
        type="button"
        aria-label={t.up(module.label)}
        title={t.up(module.label)}
        disabled={index <= 0}
        onClick={() => move(-1)}
        className={small}
      >
        ↑
      </button>
      <button
        type="button"
        aria-label={t.down(module.label)}
        title={t.down(module.label)}
        disabled={index < 0 || index >= siblings.length - 1}
        onClick={() => move(1)}
        className={small}
      >
        ↓
      </button>
      <button
        type="button"
        aria-label={t.hide(module.label)}
        onClick={() => change((current) => chooseModule(current, module.id, { hidden: true }))}
        className={small}
      >
        {t.hideShort}
      </button>
      {renaming === null ? (
        <button
          type="button"
          aria-label={t.rename(module.label)}
          onClick={() => setRenaming(module.label)}
          className={small}
        >
          {t.renameShort}
        </button>
      ) : (
        <form
          className="flex items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            // Vacío vuelve al nombre de la plantilla
            change((current) =>
              chooseModule(current, module.id, { label: renaming.trim() || undefined }),
            );
            setRenaming(null);
          }}
        >
          <input
            autoFocus
            value={renaming}
            maxLength={120}
            aria-label={t.moduleName(module.label)}
            onChange={(event) => setRenaming(event.target.value)}
            className="border-wiki-glass-line bg-wiki-bg/45 rounded-wiki h-7 w-32 min-w-0 border px-2 text-xs pointer-coarse:h-11"
          />
          <button type="submit" className={small}>
            {es.sheets.save}
          </button>
        </form>
      )}
    </div>
  );
}

/** Lo que se puede hacer con un campo al acomodar. */
export type FieldArrange = {
  /** Los ids de los campos que se ven junto a este, en orden. */
  siblings: string[];
  /** Los módulos a los que se puede mandar. */
  targets: { id: string; label: string }[];
  /** Los tipos a los que se puede convertir. */
  kinds: ConvertibleKind[];
  change: Change;
  onMove: (target: { id: string; label: string }) => void;
  onConvert: (kind: ConvertibleKind) => void;
  /** Pasarlo a Notas; nulo si ese campo no se puede. */
  onNotes: (() => void) | null;
};

export function FieldArrangeTools({
  field,
  arrange,
}: {
  field: SheetField;
  arrange: FieldArrange;
}) {
  const t = es.sheets.arrange;
  const { siblings, targets, kinds, change } = arrange;
  const index = siblings.indexOf(field.id);
  const move = (step: 1 | -1) =>
    change((current) => ({
      ...current,
      fieldOrder: moveInOrder(current.fieldOrder, siblings, field.id, step),
    }));
  const select =
    "border-wiki-glass-line bg-wiki-bg rounded-wiki min-h-8 w-full border px-1.5 text-sm pointer-coarse:min-h-11";
  return (
    <div className="border-wiki-border flex flex-col gap-1.5 border-t pt-2">
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          aria-label={t.up(field.label)}
          disabled={index <= 0}
          onClick={() => move(-1)}
          className={small}
        >
          ↑
        </button>
        <button
          type="button"
          aria-label={t.down(field.label)}
          disabled={index < 0 || index >= siblings.length - 1}
          onClick={() => move(1)}
          className={small}
        >
          ↓
        </button>
        <button
          type="button"
          aria-label={t.hide(field.label)}
          onClick={() => change((current) => chooseField(current, field.id, { hidden: true }))}
          className={small}
        >
          {t.hideShort}
        </button>
      </div>
      {targets.length > 0 && (
        <select
          aria-label={t.moveTo(field.label)}
          value=""
          onChange={(event) => {
            const target = targets.find((one) => one.id === event.target.value);
            if (target) arrange.onMove(target);
          }}
          className={select}
        >
          <option value="">{t.moveChoose}</option>
          {targets.map((target) => (
            <option key={target.id} value={target.id}>
              {target.label}
            </option>
          ))}
        </select>
      )}
      {kinds.length > 0 && (
        <select
          aria-label={t.kind(field.label)}
          value=""
          onChange={(event) => {
            const kind = kinds.find((one) => one === event.target.value);
            if (kind) arrange.onConvert(kind);
          }}
          className={select}
        >
          <option value="">{t.kindChoose}</option>
          {kinds.map((kind) => (
            <option key={kind} value={kind}>
              {es.sheets.kinds[kind]}
            </option>
          ))}
        </select>
      )}
      {arrange.onNotes && (
        <button
          type="button"
          aria-label={fieldChangesText.toNotesNamed(field.label)}
          onClick={arrange.onNotes}
          className={small}
        >
          {fieldChangesText.toNotes}
        </button>
      )}
    </div>
  );
}

/** «Ocultos»: lo que se sacó de la vista, para volver a mostrarlo. */
export function HiddenList({
  modules,
  fields,
  change,
}: {
  modules: SheetModule[];
  fields: SheetField[];
  change: Change;
}) {
  return (
    <HiddenItems
      items={[
        ...modules.map((module) => ({
          id: module.id,
          label: module.label,
          show: () => change((current) => chooseModule(current, module.id, { hidden: undefined })),
        })),
        ...fields.map((field) => ({
          id: field.id,
          label: field.label,
          show: () => change((current) => chooseField(current, field.id, { hidden: undefined })),
        })),
      ]}
    />
  );
}

export function HiddenItems({
  items,
}: {
  items: { id: string; label: string; show: () => void }[];
}) {
  const t = es.sheets.arrange;
  if (items.length === 0) return null;
  return (
    <section
      aria-label={t.hiddenTitle}
      className={`${sheetCard} flex flex-col gap-1.5 px-3.5 py-2`}
    >
      <h2 className="text-[13.5px] font-bold">{t.hiddenTitle}</h2>
      <p className="text-wiki-muted text-xs">{t.hiddenHint}</p>
      <ul className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-label={t.restore(item.label)}
              onClick={item.show}
              className={small}
            >
              {item.label} · {t.restoreShort}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
