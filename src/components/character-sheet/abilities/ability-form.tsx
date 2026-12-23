"use client";

import { type ReactNode, useState, useTransition } from "react";
import { LinkedText } from "@/components/links/linked-text";
import { es } from "@/i18n/es";
import {
  type AbilitySummary,
  CATEGORY_MAX_DEPTH,
  CATEGORY_MAX_LENGTH,
  categoryChoices,
  categoryLabel,
  categoryOptions,
  categoryPath,
  composeCategory,
} from "@/lib/sheets/abilities";
import { addAbilityCategory } from "@/server/actions/abilities";
import { NumberBox, TextBox } from "../sheet-field";

// Los datos de una habilidad, editables en el lugar. Un compañero (o quien no puede editar) los ve sin cambiar.

const input = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-wiki-muted">{label}</span>
      <span className="flex min-w-0 items-center justify-end gap-1">{children}</span>
    </div>
  );
}

export type AbilityFormValues = Omit<AbilitySummary, "id">;

export function AbilityForm({
  worldSlug,
  sheetId,
  ability,
  categories,
  canEdit,
  onChange,
  error,
  allowNewCategory = true,
}: {
  worldSlug: string;
  sheetId: string;
  ability: AbilityFormValues;
  /** Las categorías del molde y las de la ficha. */
  categories: string[];
  canEdit: boolean;
  onChange: (patch: Partial<AbilityFormValues>) => void;
  error: string | undefined;
  /** En el catálogo las categorías son las del molde: no se suman por ficha. */
  allowNewCategory?: boolean;
}) {
  const t = es.abilities.form;
  const [badNumber, setBadNumber] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [parent, setParent] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const known = [...new Set([...categories, ...(ability.category ? [ability.category] : [])])];
  const parents = categoryOptions(known).filter(
    (option) => categoryPath(option.path).length < CATEGORY_MAX_DEPTH,
  );

  if (!canEdit) {
    return (
      <div className="flex flex-col gap-1">
        {ability.category && <Row label={t.category}>{categoryLabel(ability.category)}</Row>}
        {ability.level !== null && <Row label={t.level}>{ability.level}</Row>}
        {ability.rangeText && <Row label={t.range}>{ability.rangeText}</Row>}
        {ability.description && (
          <p className="text-sm whitespace-pre-wrap">
            <LinkedText text={ability.description} />
          </p>
        )}
      </div>
    );
  }

  const addCategory = () => {
    const composed = composeCategory(parent, newCategory);
    if (!composed.ok) {
      if (composed.reason === "tooLong") {
        setCategoryError(t.categoryTooLong(CATEGORY_MAX_LENGTH));
      } else if (composed.reason === "tooDeep") {
        setCategoryError(t.categoryTooDeep(CATEGORY_MAX_DEPTH));
      }
      return;
    }
    const category = composed.value;
    setCategoryError(null);
    startTransition(async () => {
      const outcome = await addAbilityCategory({ worldSlug, sheetId, category });
      if (!outcome.ok) {
        setCategoryError(outcome.error);
        return;
      }
      setNewCategory("");
      onChange({ category });
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <Row label={t.name}>
        <TextBox
          label={t.name}
          value={ability.name}
          disabled={false}
          multiline={false}
          onCommit={(name) => onChange({ name })}
        />
      </Row>
      <Row label={t.category}>
        <select
          aria-label={t.category}
          value={ability.category ?? ""}
          onChange={(event) => onChange({ category: event.target.value || null })}
          className={input}
        >
          <option value="">{t.noCategory}</option>
          {categoryChoices(known).map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      </Row>
      {allowNewCategory && (
        <div className="flex flex-wrap items-center justify-end gap-1">
          {parents.length > 0 && (
            <select
              aria-label={t.parentCategory}
              title={t.parentCategory}
              value={parent}
              onChange={(event) => {
                setParent(event.target.value);
                setCategoryError(null);
              }}
              className={`${input} max-w-full pointer-coarse:min-h-11`}
            >
              <option value="">
                {t.parentCategory} {t.noParent}
              </option>
              {parents.map((option) => (
                <option key={option.path} value={option.path}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
          <input
            aria-label={t.newCategory}
            placeholder={t.newCategory}
            value={newCategory}
            maxLength={CATEGORY_MAX_LENGTH}
            onChange={(event) => setNewCategory(event.target.value)}
            className={input}
          />
          <button
            type="button"
            disabled={busy || newCategory.trim() === ""}
            onClick={addCategory}
            className="text-wiki-link text-sm hover:underline disabled:opacity-50"
          >
            {t.addCategory}
          </button>
        </div>
      )}
      {categoryError && (
        <p role="alert" className="text-wiki-danger text-xs">
          {categoryError}
        </p>
      )}
      <Row label={t.level}>
        <NumberBox
          label={t.level}
          value={ability.level}
          disabled={false}
          min={0}
          onCommit={(value) => {
            setBadNumber(false);
            onChange({ level: value });
          }}
          onInvalid={() => setBadNumber(true)}
        />
      </Row>
      <Row label={t.range}>
        <TextBox
          label={t.range}
          value={ability.rangeText ?? ""}
          disabled={false}
          multiline={false}
          onCommit={(text) => onChange({ rangeText: text.trim() === "" ? null : text })}
        />
      </Row>
      <div className="flex flex-col gap-0.5 text-sm">
        <span className="text-wiki-muted">{t.description}</span>
        <TextBox
          label={t.description}
          value={ability.description}
          disabled={false}
          multiline
          onCommit={(description) => onChange({ description })}
        />
      </div>
      {(badNumber || error) && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error ?? es.sheets.errors.invalid}
        </p>
      )}
    </div>
  );
}
