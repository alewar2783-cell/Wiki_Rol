"use client";

import { type ReactNode, useState } from "react";
import { LinkedText } from "@/components/links/linked-text";
import { es } from "@/i18n/es";
import {
  atLeastZero,
  isGrade,
  type ItemOptionLists,
  type SheetItem,
  takesGrade,
  typeLabels,
} from "@/lib/sheets/inventory";
import { NumberBox, TextBox } from "../sheet-field";

// Los datos de un objeto, editables en el lugar. Sirve para una ficha y para el catálogo.

export type ItemFormValues = Pick<
  SheetItem,
  | "name"
  | "quantity"
  | "uses"
  | "types"
  | "rarity"
  | "grade"
  | "slotKey"
  | "slotCost"
  | "description"
>;

const input = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-wiki-muted">{label}</span>
      <span className="flex min-w-0 items-center justify-end gap-1">{children}</span>
    </div>
  );
}

export function ItemForm({
  item,
  options,
  slots,
  canEdit,
  onChange,
  errors,
}: {
  item: ItemFormValues;
  options: ItemOptionLists;
  /** Los espacios a los que puede ir. */
  slots: { key: string; label: string }[];
  canEdit: boolean;
  onChange: (patch: Partial<ItemFormValues>) => void;
  errors: string | undefined;
}) {
  const t = es.inventory.form;
  const [badNumber, setBadNumber] = useState(false);
  const [badGrade, setBadGrade] = useState(false);
  const number = (commit: (value: number | null) => void) => ({
    disabled: false,
    min: 0,
    onCommit: (value: number | null) => {
      setBadNumber(false);
      commit(value);
    },
    onInvalid: () => setBadNumber(true),
  });
  const slot = slots.find((one) => one.key === item.slotKey);
  const types = [...new Set([...options.types, ...item.types])];
  const rarities = [...new Set([...options.rarities, ...(item.rarity ? [item.rarity] : [])])];

  if (!canEdit) {
    return (
      <div className="flex flex-col gap-1">
        <Row label={t.quantity}>
          <span className="tabular-nums">{item.quantity}</span>
        </Row>
        {item.uses !== null && (
          <Row label={t.uses}>
            <span className="tabular-nums">{item.uses}</span>
          </Row>
        )}
        {item.types.length > 0 && (
          <Row label={t.types}>{typeLabels(item, options.graded).join(", ")}</Row>
        )}
        {item.rarity && <Row label={t.rarity}>{item.rarity}</Row>}
        {slot && (
          <Row label={t.slot}>
            {slot.label} ({item.slotCost})
          </Row>
        )}
        {item.description && (
          <p className="text-sm whitespace-pre-wrap">
            <LinkedText text={item.description} />
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Row label={t.name}>
        <TextBox
          label={t.name}
          value={item.name}
          disabled={false}
          multiline={false}
          onCommit={(name) => onChange({ name })}
        />
      </Row>
      <Row label={t.quantity}>
        <NumberBox
          label={t.quantity}
          value={item.quantity}
          {...number((value) => onChange({ quantity: atLeastZero(value) }))}
        />
      </Row>
      <Row label={t.uses}>
        <NumberBox
          label={t.uses}
          value={item.uses}
          {...number((value) => onChange({ uses: value === null ? null : atLeastZero(value) }))}
        />
      </Row>
      <fieldset className="flex flex-col gap-1 text-sm">
        <legend className="text-wiki-muted">{t.types}</legend>
        <div className="flex flex-wrap gap-1">
          {types.map((type) => {
            const on = item.types.includes(type);
            return (
              <button
                key={type}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() =>
                  onChange({
                    types: on
                      ? item.types.filter((other) => other !== type)
                      : [...item.types, type],
                  })
                }
                className={`border-wiki-border rounded-full border px-2 py-0.5 text-xs ${
                  on ? "bg-wiki-accent text-wiki-bg" : "bg-wiki-bg text-wiki-muted"
                }`}
              >
                {type}
              </button>
            );
          })}
        </div>
      </fieldset>
      <Row label={t.rarity}>
        <select
          aria-label={t.rarity}
          value={item.rarity ?? ""}
          onChange={(event) => onChange({ rarity: event.target.value || null })}
          className={input}
        >
          <option value="">{t.noRarity}</option>
          {rarities.map((rarity) => (
            <option key={rarity}>{rarity}</option>
          ))}
        </select>
      </Row>
      {takesGrade(item, options.graded) && (
        <Row label={t.grade}>
          <NumberBox
            label={t.grade}
            value={item.grade}
            disabled={false}
            onCommit={(value) => {
              const ok = value === null || isGrade(value);
              setBadGrade(!ok);
              if (ok) onChange({ grade: value });
            }}
            onInvalid={() => setBadGrade(true)}
          />
        </Row>
      )}
      {badGrade && (
        <p role="alert" className="text-wiki-danger text-xs">
          {t.badGrade}
        </p>
      )}
      <Row label={t.slot}>
        <select
          aria-label={t.slot}
          value={item.slotKey ?? ""}
          onChange={(event) => onChange({ slotKey: event.target.value || null })}
          className={input}
        >
          <option value="">{es.inventory.noSlot}</option>
          {slots.map((one) => (
            <option key={one.key} value={one.key}>
              {one.label}
            </option>
          ))}
          {item.slotKey && !slot && <option value={item.slotKey}>{item.slotKey}</option>}
        </select>
        {item.slotKey && (
          <NumberBox
            label={t.slotCost}
            value={item.slotCost}
            {...number((value) => {
              if (value !== null) onChange({ slotCost: value });
              else setBadNumber(true);
            })}
          />
        )}
      </Row>
      {item.slotKey && !slot && (
        <p role="status" className="text-wiki-warning text-xs">
          {t.slotMissing}
        </p>
      )}
      <div className="flex flex-col gap-0.5 text-sm">
        <span className="text-wiki-muted">{t.description}</span>
        <TextBox
          label={t.description}
          value={item.description}
          disabled={false}
          multiline
          onCommit={(description) => onChange({ description })}
        />
      </div>
      {(badNumber || errors) && (
        <p role="alert" className="text-wiki-danger text-xs">
          {errors ?? es.sheets.errors.invalid}
        </p>
      )}
    </div>
  );
}
