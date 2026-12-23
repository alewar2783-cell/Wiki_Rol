import { sheetChangeText as t } from "@/i18n/sheet-changes";
import { rowStore, type RowStore, withLock } from "./idb";
import type { SheetCopy, SheetCopyField, SheetCopyItem } from "./own-copy";
import { CHANGES_DB } from "./policy";

// Los cambios de la ficha hechos sin conexión y todavía sin enviar (T6c, NFR-04c). Los números se anotan como DIFERENCIA
// («Vida: −5») y se suman a lo que haya al llegar; lo demás anota también lo que se vio, para notar si cambió en la web. Viven
// en su propia base, como lo escrito en el diario (unsent.ts): nada de lo que borra copias los toca, no vencen, y cada fila es
// de una cuenta. Cada una se cuenta sola, aunque la copia de la ficha ya no esté. Lo usan la web y la app sin conexión.

/** Los pasos que recibe la base (receive_sheet_sends). */
export type SheetChangeKind = "field" | "item" | "add-item" | "delete-item";

export type SheetChange = {
  /** El identificador del envío, y el de lo que se agregó: los cambios que siguen lo nombran así. */
  id: string;
  account: string;
  at: number;
  /** La ficha, y de quién es. */
  sheet: string;
  name: string;
  worldName: string;
  path: string;
  do: SheetChangeKind;
  /** El campo o el objeto. */
  target: string;
  /** Qué parte: `current`, `quantity`, `description`… Vacío al agregar y al borrar. */
  part: string;
  /** Cómo se llama lo que cambió. */
  label: string;
  /** Un número que cambió: cuánto. Si no, `value` es lo que quedó. */
  delta?: number;
  value?: unknown;
  /** Lo que decía la ficha antes del primer cambio. */
  seen?: unknown;
  /** Lo que se agregó, entero. */
  patch?: Record<string, unknown>;
  /**
   * `sending`: se confirmó, y puede haber llegado aunque no haya respuesta: ya no se cambia. `done`: llegó, y falta bajar la
   * ficha nueva. `changed`: en la web dice otra cosa, y hay que elegir. `failed`: no se pudo aplicar.
   */
  state?: "sending" | "done" | "changed" | "failed";
};

export type ChangesStore = RowStore<SheetChange>;
export const deviceChanges: ChangesStore = rowStore(CHANGES_DB, "cambios");
/** Enviar y bajar la ficha van de a uno: una copia pedida antes de enviar no trae lo que se envió. */
export const withChangesLock = <T>(work: () => Promise<T>) =>
  withLock(CHANGES_DB, true, work) as Promise<T>;

const byTime = (a: SheetChange, b: SheetChange) => a.at - b.at || a.id.localeCompare(b.id);
/** Los de esta cuenta, en el orden en que se hicieron. */
export const listChanges = (
  account: string,
  store: ChangesStore = deviceChanges,
): Promise<SheetChange[]> =>
  store.run("readonly", async (rows) =>
    (await rows.all()).filter((row) => row.account === account).sort(byTime),
  );

/** Lo que falta enviar, o no se pudo aplicar: lo que llegó y espera la ficha nueva ya no cuenta. */
export const pendingChanges = (rows: readonly SheetChange[]) =>
  rows.filter((row) => row.state !== "done");
const isOpen = (row: SheetChange) => row.state === undefined || row.state === "changed";

/** Cambia la lista en una sola transacción, y la devuelve como quedó. */
export const editChanges = (
  account: string,
  work: (rows: SheetChange[]) => SheetChange[],
  store: ChangesStore = deviceChanges,
): Promise<SheetChange[]> =>
  store.run("readwrite", async (table) => {
    const before = (await table.all()).filter((row) => row.account === account).sort(byTime);
    const after = work(before);
    const kept = new Set(after.map((row) => row.id));
    for (const row of before) if (!kept.has(row.id)) await table.delete(row.id);
    for (const row of after) if (!before.includes(row)) await table.put(row);
    return after;
  });

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const isNumber = (value: unknown): value is number => typeof value === "number";
/** Sin la cola de decimales de sumar 0,1 varias veces. */
const plus = (a: number, b: number) => Math.round((a + b) * 1e6) / 1e6;

/** Anota un cambio. Lo que sigue cambiando lo mismo se junta en una sola línea; si volvió a como estaba, no queda nada. */
export function recordChange(rows: readonly SheetChange[], next: SheetChange): SheetChange[] {
  const added = rows.find((row) => row.id === next.target && row.do === "add-item" && isOpen(row));
  if (next.do === "delete-item") {
    const rest = rows.filter((row) => !(row.target === next.target && isOpen(row)));
    return added ? rest : [...rest, next];
  }
  if (next.do === "item" && added && next.part !== "equipped") {
    const patch = { ...added.patch };
    if (next.delta === undefined) patch[next.part] = next.value;
    else
      patch[next.part] = plus(
        isNumber(patch[next.part]) ? (patch[next.part] as number) : 0,
        next.delta,
      );
    const { name, ...others } = patch;
    const renamed = typeof name === "string" ? name : added.label;
    return rows.map((row) => {
      if (row === added) return { ...row, label: renamed, patch: others };
      return row.target === added.id ? { ...row, label: renamed } : row;
    });
  }
  const before = rows.find(
    (row) =>
      row.do === next.do && row.target === next.target && row.part === next.part && isOpen(row),
  );
  const merged = before && next.part ? joined(before, next) : next;
  const undone =
    merged.delta === undefined
      ? "value" in merged && same(merged.value, merged.seen)
      : merged.delta === 0;
  if (!before || !next.part) return undone ? [...rows] : [...rows, merged];
  return rows.flatMap((row) => (row !== before ? [row] : undone ? [] : [merged]));
}

function joined(before: SheetChange, next: SheetChange): SheetChange {
  const { delta, value, ...base } = before;
  const label = next.label;
  if (next.delta === undefined) return { ...base, label, value: next.value };
  if (delta !== undefined) return { ...base, label, delta: plus(delta, next.delta) };
  return { ...base, label, value: isNumber(value) ? plus(value, next.delta) : next.value };
}

/** Saca un cambio de la lista; si era algo que se agregó, también lo que se le cambió después. */
export const removeChange = (rows: readonly SheetChange[], id: string) =>
  rows.filter((row) => row.id !== id && (row.target !== id || row.state === "sending"));

// ——— La ficha con los cambios puestos ———

/** Los topes de la ficha, para mostrar lo mismo que va a quedar. El que decide es el servidor, al llegar. */
export function fieldValueWith(
  field: Pick<SheetCopyField, "kind" | "coin" | "negative" | "formula" | "value">,
  part: string,
  next: unknown,
): Record<string, unknown> {
  const value = { ...field.value, [part]: next };
  if (field.coin && isNumber(next)) return { ...value, [part]: Math.max(0, next) };
  if (field.kind !== "resource" || !isNumber(value.current)) return value;
  const { max } = value;
  const lowest = field.negative && isNumber(max) ? Math.min(0, 1 - max) : 0;
  // Una deuda que ya estaba no se achica sola
  const floor = Math.min(lowest, isNumber(field.value.current) ? field.value.current : lowest);
  const top = !field.formula && isNumber(max) ? Math.max(max, 0) : Infinity;
  return { ...value, current: Math.min(Math.max(value.current, floor), top) };
}

/** En la copia el espacio es `slot`; en la base, `slot_key`. */
const itemPart = (part: string) =>
  (({ slot_key: "slot", slot_cost: "slotCost" }) as Record<string, string>)[part] ?? part;

const newItem = (row: SheetChange): SheetCopyItem => ({
  id: row.id,
  name: row.label,
  equipped: false,
  quantity: 1,
  uses: null,
  types: [],
  rarity: null,
  grade: null,
  slot: null,
  slotCost: 1,
  description: "",
  notes: [],
  ...Object.fromEntries(
    Object.entries(row.patch ?? {}).map(([part, value]) => [itemPart(part), value]),
  ),
});

/** Lo que dice la ficha donde apunta un cambio; `undefined` si ya no está. */
export function currentValue(copy: SheetCopy, row: SheetChange): unknown {
  if (row.do === "field") {
    const field = copy.modules.flatMap((one) => one.fields).find((one) => one.id === row.target);
    return field && (field.value[row.part] ?? null);
  }
  const item = copy.items.find((one) => one.id === row.target);
  return item && ((item as unknown as Record<string, unknown>)[itemPart(row.part)] ?? null);
}

const valueWith = (row: SheetChange, current: unknown) =>
  row.delta === undefined ? row.value : plus(isNumber(current) ? current : 0, row.delta);

/** La ficha guardada con lo que se cambió sin conexión. Lo que ya no está en la copia se saltea. */
export function withChanges(copy: SheetCopy, rows: readonly SheetChange[]): SheetCopy {
  let { items, modules } = copy;
  for (const row of rows) {
    if (row.sheet !== copy.id || row.state === "failed") continue;
    if (row.do === "field") {
      modules = modules.map((one) => ({
        ...one,
        fields: one.fields.map((field) =>
          field.id === row.target
            ? {
                ...field,
                value: fieldValueWith(field, row.part, valueWith(row, field.value[row.part])),
              }
            : field,
        ),
      }));
    } else if (row.do === "add-item") items = [...items, newItem(row)];
    else if (row.do === "delete-item") items = items.filter((item) => item.id !== row.target);
    else {
      const part = itemPart(row.part);
      items = items.map((item) => {
        if (item.id !== row.target) return item;
        const next = valueWith(row, (item as unknown as Record<string, unknown>)[part]);
        return { ...item, [part]: row.delta !== undefined ? Math.max(0, next as number) : next };
      });
    }
  }
  return { ...copy, modules, items };
}

/** Lo que el jugador quiso hacer: sumar o restar, o dejar un valor. */
export type Wish = Pick<SheetChange, "target" | "part" | "label"> & { do: "field" | "item" } & (
    { add: number } | { set: unknown }
  );
/** De quién es y dónde está lo que se cambia: lo llevan todas las filas. */
export type ChangeBase = Pick<SheetChange, "account" | "sheet" | "name" | "worldName" | "path">;

/**
 * Anota lo que el jugador quiso, contra la ficha como la ve ahora: si tenía 3 de vida y le restan 5, la diferencia es −3. Lo
 * que ya no está, o queda igual, no anota nada.
 */
export function recordWish(
  rows: readonly SheetChange[],
  copy: SheetCopy,
  base: ChangeBase,
  wish: Wish,
  at: number,
  id: string,
): SheetChange[] {
  const { do: kind, target, part, label } = wish;
  const row = { ...base, id, at, do: kind, target, part, label };
  const now = withChanges(copy, rows);
  const seen = currentValue(now, row);
  if (seen === undefined) return [...rows];
  const wanted: SheetChange =
    "add" in wish ? { ...row, delta: wish.add } : { ...row, value: wish.set };
  const value = currentValue(withChanges(now, [wanted]), row);
  if (same(value, seen)) return [...rows];
  return recordChange(rows, {
    ...row,
    seen,
    ...(isNumber(value) && isNumber(seen) ? { delta: plus(value, -seen) } : { value }),
  });
}

/** ¿En la web dice algo distinto de lo que se vio y de lo que se quiere poner? Los números nunca chocan: se suman. */
export function clashes(copy: SheetCopy, row: SheetChange): boolean {
  if (row.do !== "field" && row.do !== "item") return false;
  if (row.delta !== undefined) return false;
  const current = currentValue(copy, row);
  if (current === undefined || same(current, row.value)) return false;
  return row.state === "changed" || !same(current, row.seen);
}

// ——— Cómo se cuenta ———

const numbers = new Intl.NumberFormat("es", { maximumFractionDigits: 6 });
const signed = (value: number) => `${value < 0 ? "−" : "+"}${numbers.format(Math.abs(value))}`;

/** Un valor para leer. `slots`: cómo se llama cada espacio. */
export function valueText(value: unknown, slots: ReadonlyMap<string, string> = new Map()): string {
  if (value === true) return t.on;
  if (value === false || value === undefined) return t.off;
  if (isNumber(value)) return numbers.format(value);
  if (Array.isArray(value)) return value.length > 0 ? value.join(", ") : t.none;
  if (typeof value !== "string" || !value.trim()) return t.none;
  return slots.get(value) ?? value;
}

export const slotLabels = (copy: Pick<SheetCopy, "modules">) =>
  new Map(
    copy.modules.flatMap((one) =>
      one.fields.flatMap((field) =>
        field.kind === "slot" ? [[field.key, field.label] as const] : [],
      ),
    ),
  );

/** «Vida», «Vida (máximo)», «Cuerda (cantidad)». */
export function changeName(row: SheetChange): string {
  const part = t.parts[row.part];
  return part ? `${row.label} (${part})` : row.label;
}

/** Un texto largo se corta: es una línea de la lista. */
const LINE = 120;
/** «Vida: −5», «Agregaste Cuerda». */
export function changeText(row: SheetChange, slots?: ReadonlyMap<string, string>): string {
  if (row.do === "add-item") {
    const quantity = row.patch?.quantity;
    const many = isNumber(quantity) && quantity !== 1 ? ` × ${numbers.format(quantity)}` : "";
    return t.added(row.label + many);
  }
  if (row.do === "delete-item") return t.deleted(row.label);
  const value =
    row.delta === undefined
      ? valueText(row.value, row.part === "slot_key" ? slots : undefined)
      : signed(row.delta);
  return t.line(
    changeName(row),
    value.length > LINE ? `${value.slice(0, LINE).trimEnd()}…` : value,
  );
}
