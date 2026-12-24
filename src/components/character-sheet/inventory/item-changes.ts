"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useCallback, useMemo, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { slotFor } from "@/lib/sheets/equipment-zones";
import { type SheetItem, slotUsage } from "@/lib/sheets/inventory";
import type { SheetField } from "@/lib/sheets/variables";
import { type ItemPatch, setSheetItemEquipped, updateSheetItem } from "@/server/actions/inventory";
import type { SheetOutcome } from "@/server/actions/sheets";

// Los cambios de un objeto se ven al instante y se guardan solos, como los campos de la ficha: si
// la base los rechaza, el objeto vuelve al valor anterior y dice por qué.

export type ItemChange = Partial<Omit<SheetItem, "id" | "sheetId" | "pageId">>;

export type ItemChanges = {
  pending: Record<string, Record<string, unknown>>;
  /** Con − − − seguidos hay varios guardados en camino: lo optimista se quita con el último. */
  inFlight: Record<string, number>;
  /** Ya guardados, pero sin la ficha nueva todavía: otro − ahora contaría desde el valor viejo. */
  settled: string[];
};

export const noChanges: ItemChanges = { pending: {}, inFlight: {}, settled: [] };

function without<T>(all: Record<string, T>, key: string): Record<string, T> {
  const copy = { ...all };
  delete copy[key];
  return copy;
}

export function changeStarted(
  state: ItemChanges,
  id: string,
  patch: Record<string, unknown>,
): ItemChanges {
  return {
    pending: { ...state.pending, [id]: { ...state.pending[id], ...patch } },
    inFlight: { ...state.inFlight, [id]: (state.inFlight[id] ?? 0) + 1 },
    settled: state.settled.filter((other) => other !== id),
  };
}

export function changeFinished(state: ItemChanges, id: string, ok: boolean): ItemChanges {
  const left = (state.inFlight[id] ?? 1) - 1;
  if (left > 0) return { ...state, inFlight: { ...state.inFlight, [id]: left } };
  const inFlight = without(state.inFlight, id);
  return ok
    ? { ...state, inFlight, settled: [...state.settled, id] }
    : { ...state, inFlight, pending: without(state.pending, id) };
}

export function itemsArrived(state: ItemChanges): ItemChanges {
  if (state.settled.length === 0) return state;
  return {
    ...state,
    pending: Object.fromEntries(
      Object.entries(state.pending).filter(([id]) => !state.settled.includes(id)),
    ),
    settled: [],
  };
}

export function withPending<T extends { id: string }>(
  items: readonly T[],
  state: ItemChanges,
): T[] {
  return items.map((item) => {
    const patch = state.pending[item.id];
    return patch ? ({ ...item, ...patch } as T) : item;
  });
}

/** La pantalla habla de slotKey; la base, de slot_key. */
export function toItemPatch(change: ItemChange): ItemPatch {
  const { slotKey, slotCost, ...rest } = change;
  delete rest.equipped;
  return {
    ...rest,
    ...(slotKey !== undefined ? { slot_key: slotKey } : {}),
    ...(slotCost !== undefined ? { slot_cost: slotCost } : {}),
  };
}

/** Lo optimista de una lista (objetos de una ficha o del catálogo, habilidades): `P` es lo que se puede cambiar. */
export function useItemSaver<
  T extends { id: string },
  P extends Record<string, unknown> = ItemChange,
>(items: readonly T[], save: (id: string, patch: P) => Promise<SheetOutcome>) {
  const router = useRouter();
  const [state, setState] = useState(noChanges);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [, startTransition] = useTransition();
  const [seen, setSeen] = useState(items);
  if (seen !== items) {
    setSeen(items);
    setState(itemsArrived);
  }

  const change = useCallback(
    (id: string, patch: P) => {
      setErrors((all) => without(all, id));
      setState((current) => changeStarted(current, id, patch));
      startTransition(async () => {
        const outcome = await save(id, patch);
        if (!outcome.ok) setErrors((all) => ({ ...all, [id]: outcome.error }));
        // También si falló: un cambio de dos pasos pudo quedar por la mitad
        router.refresh();
        setState((current) => changeFinished(current, id, outcome.ok));
      });
    },
    [router, save],
  );

  const invalid = useCallback((id: string) => {
    setErrors((all) => ({ ...all, [id]: es.sheets.errors.invalid }));
  }, []);

  return {
    items: useMemo(() => withPending(items, state), [items, state]),
    change,
    invalid,
    errors,
    saving: Object.keys(state.pending).length > 0,
  };
}

export function useItemChanges(
  items: readonly SheetItem[],
  worldSlug: string,
  /** Los campos de la ficha: de ahí salen los espacios. */
  fields: readonly SheetField[],
) {
  const save = useCallback(
    async (itemId: string, change: ItemChange): Promise<SheetOutcome> => {
      const patch = toItemPatch(change);
      // Primero a qué espacio va y después ponérselo: la base mira el lugar libre en cada paso
      if (Object.keys(patch).length > 0) {
        const outcome = await updateSheetItem({ worldSlug, itemId, patch });
        if (!outcome.ok) return outcome;
      }
      return change.equipped !== undefined
        ? setSheetItemEquipped({ worldSlug, itemId, equipped: change.equipped })
        : { ok: true };
    },
    [worldSlug],
  );
  const saver = useItemSaver(items, save);
  const { items: current, change: commit } = saver;
  const change = useCallback(
    (id: string, patch: ItemChange) => {
      const item = current.find((one) => one.id === id);
      const slotKey =
        patch.equipped && patch.slotKey === undefined && item && !item.slotKey
          ? slotFor(item, slotUsage(fields, current))
          : null;
      commit(id, slotKey ? { ...patch, slotKey } : patch);
    },
    [commit, current, fields],
  );
  return { ...saver, change };
}
