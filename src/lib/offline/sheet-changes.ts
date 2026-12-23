import { sheetChangeText as t } from "@/i18n/sheet-changes";
import { rowStore, type RowStore, withLock } from "./idb";
import type { AbilityCost } from "@/lib/sheets/abilities";
import type { SheetCopy, SheetCopyAbility, SheetCopyField, SheetCopyItem } from "./own-copy";
import { CHANGES_DB } from "./policy";

// Los cambios de la ficha hechos sin conexión y todavía sin enviar (T6c, NFR-04c). Los números se anotan como DIFERENCIA
// («Vida: −5») y se suman a lo que haya al llegar; lo demás anota también lo que se vio, para notar si cambió en la web. Viven
// en su propia base, como lo escrito en el diario (unsent.ts): nada de lo que borra copias los toca, no vencen, y cada fila es
// de una cuenta. Cada una se cuenta sola, aunque la copia de la ficha ya no esté. Lo usan la web y la app sin conexión.

/** Los pasos que recibe la base (receive_sheet_sends). */
export type SheetChangeKind =
  | "field"
  | "item"
  | "add-item"
  | "delete-item"
  | "ability"
  | "add-ability"
  | "delete-ability"
  | "use";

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
  /** El campo, el objeto o la habilidad. */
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
  /** Al usar una habilidad: el máximo de cada barra, con fórmulas y efectos, y si ya aceptó quedar bajo 0. */
  maxes?: Record<string, number>;
  confirm?: true;
  /**
   * `sending`: se confirmó, y puede haber llegado aunque no haya respuesta: ya no se cambia. `done`: llegó, y falta bajar la
   * ficha nueva. `changed`: en la web dice otra cosa, y hay que elegir. `confirm`: usarla dejaría algo bajo 0, y hay
   * que aceptarlo. `failed`: no se pudo aplicar.
   */
  state?: "sending" | "done" | "changed" | "confirm" | "failed";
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
const isAdded = (row: SheetChange) => row.do === "add-item" || row.do === "add-ability";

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

/**
 * Anota un cambio. Lo que sigue cambiando lo mismo se junta en una sola línea; si volvió a como estaba, no queda nada. Usar una
 * habilidad corta: lo que se cambia después no se junta con lo de antes, porque el gasto depende del orden.
 */
export function recordChange(all: readonly SheetChange[], next: SheetChange): SheetChange[] {
  // Sin un máximo de usos no hay usos que contar
  const rows =
    next.part === "usesMax" && next.value === null
      ? all.filter(
          (row) => !(row.target === next.target && row.part === "usesCurrent" && isOpen(row)),
        )
      : all;
  const added = rows.find((row) => row.id === next.target && isAdded(row) && isOpen(row));
  const used = rows.some((row) => row.do === "use" && row.target === next.target);
  if (next.do === "delete-item" || next.do === "delete-ability") {
    if (used) return [...rows, next]; // lo que gastó al usarla, gastado está
    const rest = rows.filter((row) => !(row.target === next.target && isOpen(row)));
    return added ? rest : [...rest, next];
  }
  if ((next.do === "item" || next.do === "ability") && added && !used && next.part !== "equipped") {
    const { name, ...patch } = patchWith(added.patch ?? {}, next);
    const label = typeof name === "string" ? name : added.label;
    return rows.map((row) => {
      if (row === added) return { ...row, label, patch };
      return row.target === added.id ? { ...row, label } : row;
    });
  }
  const lastUse = rows.findLastIndex((row) => row.do === "use" && row.sheet === next.sheet);
  const before = rows.find(
    (row, index) =>
      index > lastUse &&
      row.do === next.do &&
      row.target === next.target &&
      row.part === next.part &&
      isOpen(row),
  );
  const merged = before && next.part ? joined(before, next) : next;
  const undone =
    merged.delta === undefined
      ? "value" in merged && same(merged.value, merged.seen)
      : merged.delta === 0;
  if (!before || !next.part) return undone ? [...rows] : [...rows, merged];
  return rows.flatMap((row) => (row !== before ? [row] : undone ? [] : [merged]));
}

/** Lo que se agregó, con algo cambiado antes de enviarlo. */
function patchWith(patch: Record<string, unknown>, next: SheetChange): Record<string, unknown> {
  const { part } = next;
  const value =
    next.delta === undefined ? next.value : valueWith(next, patch[part] ?? next.seen ?? null);
  const { usesCurrent, ...others } = patch;
  // Con otro máximo de usos, los que quedan salen de nuevo del máximo
  if (part === "usesMax") return { ...others, usesMax: value };
  return { ...others, ...(usesCurrent === undefined ? {} : { usesCurrent }), [part]: value };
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

const newAbility = (row: SheetChange): SheetCopyAbility => ({
  id: row.id,
  name: row.label,
  category: null,
  level: null,
  rangeText: null,
  usesMax: null,
  usesCurrent: isNumber(row.patch?.usesMax) ? row.patch.usesMax : null,
  recovery: "manual",
  isActive: false,
  costs: [],
  description: "",
  notes: [],
  ...row.patch,
});

/** Lo que dice la ficha donde apunta un cambio; `undefined` si ya no está. */
export function currentValue(copy: SheetCopy, row: SheetChange): unknown {
  if (row.do === "field") {
    const field = copy.modules.flatMap((one) => one.fields).find((one) => one.id === row.target);
    return field && (field.value[row.part] ?? null);
  }
  const one =
    row.do === "ability"
      ? copy.abilities.find((ability) => ability.id === row.target)
      : copy.items.find((item) => item.id === row.target);
  return one && ((one as unknown as Record<string, unknown>)[itemPart(row.part)] ?? null);
}

const valueWith = (row: SheetChange, current: unknown) =>
  row.delta === undefined ? row.value : plus(isNumber(current) ? current : 0, row.delta);

type Parts = Pick<SheetCopy, "modules" | "items" | "abilities">;
const mapFields = (
  modules: SheetCopy["modules"],
  work: (field: SheetCopyField) => SheetCopyField,
): SheetCopy["modules"] => modules.map((one) => ({ ...one, fields: one.fields.map(work) }));

/** La ficha después de UN cambio. */
function partsWith(copy: Parts, row: SheetChange): Parts {
  const { modules, items, abilities } = copy;
  const { target } = row;
  const nextOf = (one: object, part: string) =>
    valueWith(row, (one as Record<string, unknown>)[part]);
  switch (row.do) {
    case "field":
      return {
        ...copy,
        modules: mapFields(modules, (field) =>
          field.id === target
            ? { ...field, value: fieldValueWith(field, row.part, nextOf(field.value, row.part)) }
            : field,
        ),
      };
    case "add-item":
      return { ...copy, items: [...items, newItem(row)] };
    case "delete-item":
      return { ...copy, items: items.filter((item) => item.id !== target) };
    case "item": {
      const part = itemPart(row.part);
      return {
        ...copy,
        items: items.map((item) => {
          if (item.id !== target) return item;
          const next = nextOf(item, part);
          return { ...item, [part]: row.delta !== undefined ? Math.max(0, next as number) : next };
        }),
      };
    }
    case "add-ability":
      return { ...copy, abilities: [...abilities, newAbility(row)] };
    case "delete-ability":
      return { ...copy, abilities: abilities.filter((ability) => ability.id !== target) };
    case "ability":
      return {
        ...copy,
        abilities: abilities.map((ability) =>
          ability.id === target
            ? abilityWith(ability, row.part, nextOf(ability, row.part))
            : ability,
        ),
      };
    case "use": {
      const ability = abilities.find((one) => one.id === target);
      return ability ? spend(copy, ability) : copy;
    }
  }
}

/** Los usos que quedan nunca pasan del máximo. */
function abilityWith(ability: SheetCopyAbility, part: string, next: unknown): SheetCopyAbility {
  const after = { ...ability, [part]: next };
  const { usesMax, usesCurrent } = after;
  const left = usesMax === null ? null : Math.max(0, Math.min(usesCurrent ?? usesMax, usesMax));
  return { ...after, usesCurrent: left };
}

/** Lo que gasta usar una habilidad. */
function spend(copy: Parts, ability: SheetCopyAbility): Parts {
  let { modules, items } = copy;
  for (const cost of ability.costs) {
    if (cost.kind === "item")
      items = items.map((item) =>
        item.id === cost.itemId
          ? { ...item, quantity: Math.max(0, item.quantity - cost.amount) }
          : item,
      );
    else
      modules = mapFields(modules, (field) => {
        if (field.key !== cost.key) return field;
        const left = plus(isNumber(field.value.current) ? field.value.current : 0, -cost.amount);
        const current = field.negative ? left : Math.max(0, left);
        return { ...field, value: { ...field.value, current } };
      });
  }
  const abilities = copy.abilities.map((one) =>
    one === ability ? abilityWith(one, "usesCurrent", (one.usesCurrent ?? 0) - 1) : one,
  );
  return { modules, items, abilities };
}

/** La ficha guardada con lo que se cambió sin conexión. Lo que ya no está en la copia se saltea. */
export const withChanges = (copy: SheetCopy, rows: readonly SheetChange[]): SheetCopy => ({
  ...copy,
  ...rows
    .filter((row) => row.sheet === copy.id && row.state !== "failed" && row.state !== "confirm")
    .reduce<Parts>(partsWith, {
      modules: copy.modules,
      items: copy.items,
      abilities: copy.abilities,
    }),
});

/** Lo que el jugador quiso hacer: sumar o restar, o dejar un valor. */
export type Wish = Pick<SheetChange, "target" | "part" | "label"> & {
  do: "field" | "item" | "ability";
} & ({ add: number } | { set: unknown });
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

/** ¿Alcanza para usarla? `warn`: sí, pero algo queda bajo 0. Avisa lo mismo que la web; el que decide es el servidor. */
export type UseCheck = { ok: true; warn?: string } | { ok: false; problem: string };
export function checkUse(
  copy: SheetCopy,
  id: string,
  maxes: Readonly<Record<string, number>>,
): UseCheck {
  const short = (much: number, name: string): UseCheck => ({
    ok: false,
    problem: t.use.short(numbers.format(much), name),
  });
  const ability = copy.abilities.find((one) => one.id === id);
  if (!ability || ability.fixed?.includes("costs")) return { ok: false, problem: t.use.online };
  if (ability.usesMax !== null && !ability.usesCurrent) return { ok: false, problem: t.use.noUses };
  const left = new Map<string, number>();
  const warns: string[] = [];
  for (const cost of ability.costs) {
    if (cost.kind === "item") {
      const item = copy.items.find((one) => one.id === cost.itemId);
      if (!item) return { ok: false, problem: t.use.gone };
      const next = (left.get(item.id) ?? item.quantity) - cost.amount;
      if (next < 0) return short(-next, item.name);
      left.set(item.id, next);
      continue;
    }
    const field = copy.modules.flatMap((one) => one.fields).find((one) => one.key === cost.key);
    if (!field) return { ok: false, problem: t.use.gone };
    const { current, max: own } = field.value;
    const max = maxes[field.key] ?? (isNumber(own) ? own : 0);
    const floor = field.negative ? Math.min(0, 1 - max) : 0;
    const next = plus(left.get(field.key) ?? (isNumber(current) ? current : 0), -cost.amount);
    if (next < floor) return short(plus(floor, -next), field.label);
    if (next < 0) {
      if (copy.abilityPolicy === "block") return short(-next, field.label);
      warns.push(t.use.below(field.label, `−${numbers.format(-next)}/${numbers.format(max)}`));
    }
    left.set(field.key, next);
  }
  return warns.length > 0 ? { ok: true, warn: warns.join(" ") } : { ok: true };
}

/** Anota que usó una habilidad, si todavía alcanza con lo anotado hasta ahora (dos toques no gastan de más). */
export function recordUse(
  rows: readonly SheetChange[],
  copy: SheetCopy,
  next: SheetChange,
): SheetChange[] {
  const check = checkUse(withChanges(copy, rows), next.target, next.maxes ?? {});
  return check.ok && (!check.warn || next.confirm) ? [...rows, next] : [...rows];
}

/** ¿En la web dice algo distinto de lo que se vio y de lo que se quiere poner? Los números nunca chocan: se suman. */
export function clashes(copy: SheetCopy, row: SheetChange): boolean {
  if (!row.part) return false;
  if (row.delta !== undefined) return false;
  const current = currentValue(copy, row);
  if (current === undefined || same(current, row.value)) return false;
  return row.state === "changed" || !same(current, row.seen);
}

// ——— Cómo se cuenta ———

const numbers = new Intl.NumberFormat("es", { maximumFractionDigits: 6 });
const signed = (value: number) => `${value < 0 ? "−" : "+"}${numbers.format(Math.abs(value))}`;

function plainText(value: unknown): string {
  if (value === true) return t.on;
  if (value === false || value === undefined) return t.off;
  if (isNumber(value)) return numbers.format(value);
  if (Array.isArray(value)) return value.length > 0 ? value.join(", ") : t.none;
  return typeof value === "string" && value.trim() ? value : t.none;
}

/** Un valor para leer. `names`: cómo se llama cada campo y cada objeto (sheetNames). */
export function valueText(
  part: string,
  value: unknown,
  names: ReadonlyMap<string, string> = new Map(),
): string {
  if (part === "costs" && Array.isArray(value))
    return plainText(
      (value as AbilityCost[]).map((cost) => {
        const name = cost.kind === "item" ? names.get(cost.itemId) : names.get(cost.key);
        return `${numbers.format(cost.amount)} ${name ?? t.use.unknown}`;
      }),
    );
  if (typeof value === "string" && part === "slot_key") return names.get(value) ?? value;
  if (typeof value === "string" && part === "recovery") return t.recovery[value] ?? value;
  return plainText(value);
}

/** Cómo se llama cada campo, por su clave, y cada objeto. */
export const sheetNames = (copy: Pick<SheetCopy, "modules" | "items">) =>
  new Map([
    ...copy.modules.flatMap((one) => one.fields.map((field) => [field.key, field.label] as const)),
    ...copy.items.map((item) => [item.id, item.name] as const),
  ]);

/** «Vida», «Vida (máximo)», «Cuerda (cantidad)». */
export function changeName(row: SheetChange): string {
  const part = t.parts[row.part];
  return part ? `${row.label} (${part})` : row.label;
}

/** Un texto largo se corta: es una línea de la lista. */
const LINE = 120;
/** «Vida: −5», «Agregaste Cuerda», «Usaste Chispa». */
export function changeText(row: SheetChange, names?: ReadonlyMap<string, string>): string {
  if (isAdded(row)) {
    const quantity = row.patch?.quantity;
    const many = isNumber(quantity) && quantity !== 1 ? ` × ${numbers.format(quantity)}` : "";
    return t.added(row.label + many);
  }
  if (row.do === "delete-item" || row.do === "delete-ability") return t.deleted(row.label);
  if (row.do === "use") return t.used(row.label);
  const value = row.delta === undefined ? valueText(row.part, row.value, names) : signed(row.delta);
  return t.line(
    changeName(row),
    value.length > LINE ? `${value.slice(0, LINE).trimEnd()}…` : value,
  );
}
