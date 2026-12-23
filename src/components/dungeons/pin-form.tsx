"use client";

import { TrashIcon } from "@/components/icons/trash";
import { useState } from "react";
import { esDungeons } from "@/i18n/dungeons";
import { MAX_PIN_LABEL, MAX_PIN_NOTES, MAX_PIN_QUANTITY } from "@/lib/dungeons/limits";
import {
  draftToFields,
  patchDraft,
  type PinDraft,
  type PinFields,
  validTrapDraft,
} from "@/lib/dungeons/pin-draft";
import { DEFAULT_CHECK_DICE, MAX_TRAP_DICE } from "@/lib/dungeons/trap";
import { PIN_KINDS } from "@/lib/dungeons/types";
import { BeastPicker } from "./beast-picker";
import { PageSearch, type PickedPage } from "../maps/page-search";

const t = esDungeons.pinForm;

const control = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";
const label = "text-wiki-muted text-xs tracking-wide uppercase";

type ViewProps = {
  /** Lo que se está editando (el estado lo tiene quien usa la vista). */
  pin: PinDraft;
  /** Los OTROS pisos de la mazmorra, para el destino de una escalera. */
  floors: { id: string; name: string }[];
  worldSlug: string;
  /** El mundo usa el combate: un enemigo puede ser una criatura del bestiario. */
  withBeasts?: boolean | undefined;
  /** Un pin nuevo no se puede borrar todavía. */
  isNew: boolean;
  pending: boolean;
  /** Dónde cae el pin, en palabras (casilla o «sin lugar fijo»). */
  placeText?: string | undefined;
  error?: string | null | undefined;
  onChange: (patch: Partial<PinDraft>) => void;
  onSubmit: () => void;
  onDelete: () => void;
  onCancel: () => void;
};

// El formulario de un pin, sin estado propio (se prueba con renderToStaticMarkup): tipo, etiqueta, cantidad,
// notas, si lo ven los jugadores, página destino y, solo en una escalera, el piso destino.
export function PinFormView({
  pin,
  floors,
  worldSlug,
  withBeasts = false,
  isNew,
  pending,
  placeText,
  error,
  onChange,
  onSubmit,
  onDelete,
  onCancel,
}: ViewProps) {
  return (
    <form
      data-pin-form=""
      aria-label={isNew ? t.titleNew : t.titleEdit}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="border-wiki-accent rounded-wiki flex flex-col gap-3 border p-3"
    >
      <h2 className="text-lg font-bold">{isNew ? t.titleNew : t.titleEdit}</h2>
      {placeText && <p className="text-wiki-muted text-xs">{placeText}</p>}

      <label className="flex flex-col gap-1">
        <span className={label}>{t.kind}</span>
        <select
          data-pin-kind=""
          value={pin.kind}
          onChange={(event) => onChange({ kind: event.target.value as PinDraft["kind"] })}
          className={control}
        >
          {PIN_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {esDungeons.pinKinds[kind]}
            </option>
          ))}
        </select>
      </label>

      {/* La etiqueta no se completa sola con la criatura: un pin visible se la muestra a los jugadores */}
      {withBeasts && pin.kind === "enemy" && (
        <BeastPicker
          worldSlug={worldSlug}
          value={pin.beast}
          disabled={pending}
          onPick={(beast) => onChange({ beast })}
        />
      )}

      <label className="flex flex-col gap-1">
        <span className={label}>{t.label}</span>
        <input
          data-pin-label=""
          value={pin.label}
          maxLength={MAX_PIN_LABEL}
          placeholder={t.labelPlaceholder}
          onChange={(event) => onChange({ label: event.target.value })}
          className={control}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className={label}>{t.quantity}</span>
        <input
          data-pin-quantity=""
          type="number"
          min={1}
          max={MAX_PIN_QUANTITY}
          step={1}
          value={pin.quantity}
          onChange={(event) => onChange({ quantity: event.target.value })}
          className={control}
        />
      </label>

      {pin.kind === "trap" && (
        <fieldset data-pin-trap="" className="grid grid-cols-3 gap-2">
          {(
            [
              ["checkTarget", t.trapTarget, "14", 3],
              ["checkDice", t.trapDice, DEFAULT_CHECK_DICE, MAX_TRAP_DICE],
              ["damageDice", t.trapDamage, "2d6", MAX_TRAP_DICE],
            ] as const
          ).map(([field, text, placeholder, max]) => (
            <label key={field} className="flex min-w-0 flex-col justify-end gap-1">
              <span className={label}>{text}</span>
              <input
                data-pin-trap-field={field}
                value={pin[field]}
                maxLength={max}
                placeholder={placeholder}
                onChange={(event) => onChange({ [field]: event.target.value })}
                className={`${control} w-full`}
              />
            </label>
          ))}
          <p className="text-wiki-muted col-span-3 text-xs">{t.trapHint}</p>
        </fieldset>
      )}

      <label className="flex flex-col gap-1">
        <span className={label}>{t.notes}</span>
        <textarea
          data-pin-notes=""
          value={pin.notes}
          maxLength={MAX_PIN_NOTES}
          rows={3}
          onChange={(event) => onChange({ notes: event.target.value })}
          className={control}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="flex items-center gap-2 text-sm">
          <input
            data-pin-visible=""
            type="checkbox"
            checked={pin.playerVisible}
            disabled={pending}
            onChange={(event) => onChange({ playerVisible: event.target.checked })}
          />
          {t.playerVisible}
        </span>
        <span className="text-wiki-muted text-xs">{t.playerVisibleHint}</span>
      </label>

      <div className="flex flex-col gap-1">
        <p className={label}>{t.searchTitle}</p>
        <p className="text-xs" aria-live="polite">
          {pin.targetPageId ? t.targetPage(pin.targetPageTitle ?? "…") : t.noTarget}
        </p>
        <PageSearch
          worldSlug={worldSlug}
          disabled={pending}
          onPick={(page: PickedPage) =>
            onChange({ targetPageId: page.id, targetPageTitle: page.title })
          }
        />
        {pin.targetPageId && (
          <button
            type="button"
            data-pin-clear-page=""
            disabled={pending}
            onClick={() => onChange({ targetPageId: null, targetPageTitle: null })}
            className="text-wiki-link self-start text-xs hover:underline disabled:opacity-60"
          >
            {t.clearPage}
          </button>
        )}
      </div>

      {pin.kind === "stairs" && (
        <label className="flex flex-col gap-1">
          <span className={label}>{t.targetFloor}</span>
          <select
            data-pin-floor=""
            value={pin.targetFloorId ?? ""}
            onChange={(event) => onChange({ targetFloorId: event.target.value || null })}
            className={control}
          >
            <option value="">{t.noFloor}</option>
            {floors.map((floor) => (
              <option key={floor.id} value={floor.id}>
                {floor.name}
              </option>
            ))}
          </select>
          {floors.length === 0 && (
            <span className="text-wiki-muted text-xs">{t.noOtherFloors}</span>
          )}
          <span className="text-wiki-muted text-xs">{t.oneTarget}</span>
        </label>
      )}

      <p role="alert" className="text-wiki-danger text-xs empty:hidden">
        {error}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          data-pin-save=""
          disabled={pending}
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-sm font-bold disabled:opacity-60"
        >
          {pending ? t.saving : t.save}
        </button>
        <button
          type="button"
          data-pin-cancel=""
          onClick={onCancel}
          className="border-wiki-border bg-wiki-panel rounded-wiki border px-3 py-1 text-sm"
        >
          {t.cancel}
        </button>
        {!isNew && (
          <button
            type="button"
            data-pin-delete=""
            disabled={pending}
            onClick={onDelete}
            className="border-wiki-danger text-wiki-danger rounded-wiki ml-auto inline-flex items-center gap-1 border px-3 py-1 text-sm disabled:opacity-60"
          >
            <TrashIcon size={14} aria-hidden /> {t.delete}
          </button>
        )}
      </div>
    </form>
  );
}

type Props = {
  worldSlug: string;
  withBeasts?: boolean | undefined;
  floors: { id: string; name: string }[];
  /** El borrador con el que arranca (si cambia el pin, quien lo usa cambia la `key`). */
  initial: PinDraft;
  /** Dónde cae: casilla relativa a la sala, o `null` en los dos si no tiene lugar fijo. */
  place: { dx: number | null; dy: number | null };
  isNew: boolean;
  pending: boolean;
  /** Guarda los campos; `true` si salió bien (entonces se cierra el formulario). */
  onSave: (fields: PinFields) => Promise<boolean>;
  onDelete: () => void;
  onCancel: () => void;
};

// El formulario con su estado: arma los campos al guardar y no deja que un cambio de tipo deje un piso
// destino colgado (lo suelta `patchDraft`).
export function PinForm({
  worldSlug,
  withBeasts,
  floors,
  initial,
  place,
  isNew,
  pending,
  onSave,
  onDelete,
  onCancel,
}: Props) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const fields = draftToFields(draft, place);
    if (!fields) {
      setError(t.invalidQuantity);
      return;
    }
    if (!validTrapDraft(draft)) {
      setError(t.invalidTrap);
      return;
    }
    setError(null);
    await onSave(fields);
  };

  return (
    <PinFormView
      pin={draft}
      floors={floors}
      worldSlug={worldSlug}
      withBeasts={withBeasts}
      isNew={isNew}
      pending={pending}
      placeText={place.dx === null || place.dy === null ? t.unplaced : t.placed(place.dx, place.dy)}
      error={error}
      onChange={(patch) => setDraft((current) => patchDraft(current, patch))}
      onSubmit={() => void submit()}
      onDelete={onDelete}
      onCancel={onCancel}
    />
  );
}
