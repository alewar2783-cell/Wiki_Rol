"use client";

import { ArrowsLeftRightIcon } from "@/components/icons/arrows-left-right";
import { TrashIcon } from "@/components/icons/trash";
import { VisibilityPicker } from "@/components/visibility/visibility-picker";
import { es } from "@/i18n/es";
import { manualColor } from "@/lib/graph/style";
import { MANUAL_COLORS, type ManualColor } from "@/lib/graph/types";
import type { AudienceGroups, VisibilityValue } from "@/lib/visibility";

export type ManualLinkValue = {
  label: string;
  color: ManualColor;
  directed: boolean;
  visibility: VisibilityValue;
};

type Props = {
  value: ManualLinkValue;
  groups: AudienceGroups;
  onChange: (patch: Partial<ManualLinkValue>) => void;
  onSubmit: () => void;
  /** Solo al editar: pide borrar (el primer paso). */
  onDelete?: () => void;
  /** Solo al editar: invierte el sentido (origen y destino). */
  onSwap?: () => void;
  /** Si el sentido está invertido respecto del guardado. */
  swapped?: boolean;
  /** El segundo paso de borrar: confirmar o cancelar. */
  confirmingDelete?: boolean;
  onConfirmDelete?: () => void;
  onCancelDelete?: () => void;
  pending: boolean;
  error: string | null;
};

const text = es.graph.manual;

// El formulario de una conexión manual (solo dibuja: guardar es cosa del panel).
export function ManualLinkFormView({
  value,
  groups,
  onChange,
  onSubmit,
  onDelete,
  onSwap,
  swapped = false,
  confirmingDelete = false,
  onConfirmDelete,
  onCancelDelete,
  pending,
  error,
}: Props) {
  const editing = onDelete !== undefined;
  return (
    <form
      className="flex flex-col gap-4 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending) onSubmit();
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="text-wiki-muted text-xs tracking-wide uppercase">{text.label}</span>
        <input
          value={value.label}
          maxLength={60}
          disabled={pending}
          placeholder={text.labelPlaceholder}
          onChange={(event) => onChange({ label: event.target.value })}
          className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted border px-2 py-1 disabled:opacity-60"
        />
      </label>

      <fieldset className="flex flex-col gap-1">
        <legend className="text-wiki-muted mb-1 text-xs tracking-wide uppercase">
          {text.color}
        </legend>
        <div className="flex flex-wrap gap-2">
          {MANUAL_COLORS.map((key) => (
            <button
              key={key}
              type="button"
              data-color={key}
              aria-pressed={value.color === key}
              aria-label={text.colorNames[key]}
              title={text.colorNames[key]}
              disabled={pending}
              onClick={() => onChange({ color: key })}
              style={{ backgroundColor: manualColor(key) }}
              className={`h-6 w-6 rounded-full border-2 disabled:opacity-40 ${
                value.color === key
                  ? "border-wiki-accent ring-wiki-text ring-1"
                  : "border-wiki-border"
              }`}
            />
          ))}
        </div>
      </fieldset>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={value.directed}
          disabled={pending}
          onChange={(event) => onChange({ directed: event.target.checked })}
        />
        {text.directed}
      </label>

      {onSwap && (
        <button
          type="button"
          disabled={pending}
          aria-pressed={swapped}
          onClick={onSwap}
          className="border-wiki-border hover:bg-wiki-canvas rounded-wiki inline-flex items-center gap-1 self-start border px-3 py-1 disabled:opacity-60"
        >
          <ArrowsLeftRightIcon size={14} aria-hidden /> {text.swap}
        </button>
      )}

      <VisibilityPicker
        value={value.visibility}
        groups={groups}
        inheritLabel={text.inheritLabel}
        onChange={(visibility) => onChange({ visibility })}
      />

      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={pending}
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 disabled:opacity-60"
        >
          {pending ? text.saving : editing ? text.save : text.create}
        </button>
        {editing && !confirmingDelete && (
          <button
            type="button"
            disabled={pending}
            onClick={onDelete}
            className="border-wiki-danger text-wiki-danger rounded-wiki inline-flex items-center gap-1 border px-3 py-1 disabled:opacity-60"
          >
            <TrashIcon size={14} aria-hidden /> {text.delete}
          </button>
        )}
      </div>

      {editing && confirmingDelete && (
        <div
          role="alertdialog"
          className="border-wiki-danger rounded-wiki flex flex-col gap-2 border p-2"
        >
          <p className="text-wiki-danger text-xs">{text.confirmDelete}</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={onConfirmDelete}
              className="border-wiki-danger text-wiki-danger rounded-wiki border px-3 py-1 disabled:opacity-60"
            >
              {text.confirmYes}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={onCancelDelete}
              className="border-wiki-border rounded-wiki border px-3 py-1 disabled:opacity-60"
            >
              {text.confirmNo}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
