import type { Recipe } from "@/lib/bestiary/types";
import { MAX_PIN_QUANTITY } from "./limits";
import { MAX_TRAP_TARGET, validTrapDice } from "./trap";
import type { Pin, PinKind } from "./types";

// El borrador de un pin mientras el GM lo edita en el formulario: textos tal cual se escriben
// (la cantidad también) y, al guardar, los campos que espera `savePin`.

export type PinDraft = {
  kind: PinKind;
  label: string;
  /** Texto del campo: se valida y se convierte a número al guardar. */
  quantity: string;
  notes: string;
  /** «Visible para jugadores»: los jugadores ven el pin (nunca sus notas) en una casilla visible. */
  playerVisible: boolean;
  targetPageId: string | null;
  targetPageTitle: string | null;
  targetFloorId: string | null;
  /** La criatura del bestiario, si es un enemigo que ya la tiene elegida. */
  beast: Recipe | null;
  /** La tirada de una trampa, como texto: el total a alcanzar, con qué se tira y el daño. */
  checkTarget: string;
  checkDice: string;
  damageDice: string;
};

/** Los campos de `savePin` (sin el mundo, la sala ni el id del pin). */
export type PinFields = {
  dx: number | null;
  dy: number | null;
  kind: PinKind;
  label: string;
  quantity: number;
  notes: string;
  player_visible: boolean;
  target_page_id: string | null;
  target_floor_id: string | null;
  beast: Recipe | null;
  check_target: number | null;
  check_dice: string;
  damage_dice: string;
};

export const emptyDraft = (): PinDraft => ({
  kind: "enemy",
  label: "",
  quantity: "1",
  notes: "",
  playerVisible: false,
  targetPageId: null,
  targetPageTitle: null,
  targetFloorId: null,
  beast: null,
  checkTarget: "",
  checkDice: "",
  damageDice: "",
});

export function draftOfPin(pin: Pin): PinDraft {
  return {
    kind: pin.kind,
    label: pin.label,
    quantity: String(pin.quantity),
    notes: pin.notes,
    playerVisible: pin.playerVisible,
    targetPageId: pin.target.kind === "page" ? pin.target.pageId : null,
    targetPageTitle: pin.target.kind === "page" ? pin.target.title : null,
    targetFloorId: pin.target.kind === "floor" ? pin.target.floorId : null,
    beast: pin.beast,
    checkTarget: pin.trap.target === null ? "" : String(pin.trap.target),
    checkDice: pin.trap.checkDice,
    damageDice: pin.trap.damageDice,
  };
}

/** Si la tirada escrita se puede guardar: un total de 1 a 999 (o vacío) y dados que se entiendan. */
export function validTrapDraft(draft: PinDraft): boolean {
  if (draft.kind !== "trap") return true;
  const target = draft.checkTarget.trim();
  const inRange =
    target === "" ||
    (/^\d+$/.test(target) && Number(target) >= 1 && Number(target) <= MAX_TRAP_TARGET);
  return inRange && validTrapDice(draft.checkDice) && validTrapDice(draft.damageDice);
}

/**
 * Aplica un cambio al borrador. Un pin lleva a una página o a un piso, nunca a los dos: elegir uno suelta el otro.
 * Un tipo que no es escalera tampoco puede llevar a otro piso, y solo un enemigo es una criatura: lo suelta.
 */
export function patchDraft(draft: PinDraft, patch: Partial<PinDraft>): PinDraft {
  let next = { ...draft, ...patch };
  if (patch.targetPageId) next = { ...next, targetFloorId: null };
  else if (patch.targetFloorId) next = { ...next, targetPageId: null, targetPageTitle: null };
  if (next.kind !== "enemy") next = { ...next, beast: null };
  return next.kind === "stairs" ? next : { ...next, targetFloorId: null };
}

/** Un piso destino que es el actual o que ya no existe (no está entre `floors`, los otros pisos) pasa a null. */
export function normalizeDraft(draft: PinDraft, floors: { id: string }[]): PinDraft {
  const known =
    draft.targetFloorId !== null && floors.some((one) => one.id === draft.targetFloorId);
  return known ? draft : { ...draft, targetFloorId: null };
}

/** Los campos listos para guardar, o `null` si la cantidad no es un entero de 1 a 999. Lo de otro tipo se suelta. */
export function draftToFields(
  draft: PinDraft,
  place: { dx: number | null; dy: number | null },
): PinFields | null {
  const text = draft.quantity.trim();
  if (!/^\d+$/.test(text)) return null;
  const quantity = Number(text);
  if (quantity < 1 || quantity > MAX_PIN_QUANTITY) return null;
  const trap = draft.kind === "trap";
  const target = draft.checkTarget.trim();
  return {
    dx: place.dx,
    dy: place.dy,
    kind: draft.kind,
    label: draft.label.trim(),
    quantity,
    notes: draft.notes.trim(),
    player_visible: draft.playerVisible,
    target_page_id: draft.targetPageId,
    // por las dudas, si hubiera los dos destinos gana la página (la base y la pantalla solo guardan uno)
    target_floor_id:
      draft.kind === "stairs" && draft.targetPageId === null ? draft.targetFloorId : null,
    beast: draft.kind === "enemy" ? draft.beast : null,
    check_target: trap && target !== "" ? Number(target) : null,
    check_dice: trap ? draft.checkDice.trim() : "",
    damage_dice: trap ? draft.damageDice.trim() : "",
  };
}
