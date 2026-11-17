import { MAX_PIN_QUANTITY } from "./limits";
import type { Pin, PinKind } from "./types";

// El borrador de un pin mientras el GM lo edita en el formulario: textos tal cual se escriben
// (la cantidad también) y, al guardar, los campos que espera `savePin`.

export type PinDraft = {
  kind: PinKind;
  label: string;
  /** Texto del campo: se valida y se convierte a número al guardar. */
  quantity: string;
  notes: string;
  targetPageId: string | null;
  targetPageTitle: string | null;
  targetFloorId: string | null;
};

/** Los campos de `savePin` (sin el mundo, la sala ni el id del pin). */
export type PinFields = {
  dx: number | null;
  dy: number | null;
  kind: PinKind;
  label: string;
  quantity: number;
  notes: string;
  target_page_id: string | null;
  target_floor_id: string | null;
};

export const emptyDraft = (): PinDraft => ({
  kind: "enemy",
  label: "",
  quantity: "1",
  notes: "",
  targetPageId: null,
  targetPageTitle: null,
  targetFloorId: null,
});

export function draftOfPin(pin: Pin): PinDraft {
  return {
    kind: pin.kind,
    label: pin.label,
    quantity: String(pin.quantity),
    notes: pin.notes,
    targetPageId: pin.target.kind === "page" ? pin.target.pageId : null,
    targetPageTitle: pin.target.kind === "page" ? pin.target.title : null,
    targetFloorId: pin.target.kind === "floor" ? pin.target.floorId : null,
  };
}

/** Aplica un cambio al borrador. Un tipo que no es escalera no puede llevar a otro piso: lo suelta. */
export function patchDraft(draft: PinDraft, patch: Partial<PinDraft>): PinDraft {
  const next = { ...draft, ...patch };
  return next.kind === "stairs" ? next : { ...next, targetFloorId: null };
}

/** Los campos listos para guardar, o `null` si la cantidad no es un entero de 1 a 999. */
export function draftToFields(
  draft: PinDraft,
  place: { dx: number | null; dy: number | null },
): PinFields | null {
  const text = draft.quantity.trim();
  if (!/^\d+$/.test(text)) return null;
  const quantity = Number(text);
  if (quantity < 1 || quantity > MAX_PIN_QUANTITY) return null;
  return {
    dx: place.dx,
    dy: place.dy,
    kind: draft.kind,
    label: draft.label.trim(),
    quantity,
    notes: draft.notes.trim(),
    target_page_id: draft.targetPageId,
    target_floor_id: draft.kind === "stairs" ? draft.targetFloorId : null,
  };
}
