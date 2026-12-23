import type { Rng } from "@/engines/dice/roll-die";
import { type RollResult, rollFormula } from "@/engines/dice/roll";
import { fail, ok, type Result } from "@/engines/formula/parse";
import type { VariableResult } from "@/engines/formula/variables";
import { type Modifier, rollExpression } from "@/lib/dice/roll-input";
import { rowStore, type RowStore } from "./idb";
import { ROLLS_DB } from "./policy";

// Las tiradas hechas sin conexión y todavía sin enviar (T6d, NFR-04c), en su propia base del dispositivo, como lo escrito en el
// diario: cada fila es de una cuenta y nada de lo que borra copias la toca. Una tirada no se cambia ni se saca de la lista
// antes de enviarla: si se pudiera, se podría elegir cuál contar. Las usan la app sin conexión, que tira, y la web, que envía.

/** Quién la ve: toda la partida, o quien tira y el GM. (Un jugador no hace tiradas secretas de GM.) */
export type OfflineVisibility = "all" | "private";

export type OfflineRoll = {
  /** Con el mismo identificador, el servidor no la guarda dos veces. */
  id: string;
  account: string;
  /** Cuándo se tiró (el reloj del dispositivo). */
  at: number;
  participation: string;
  name: string;
  worldName: string;
  label: string;
  /** Como estaba escrita («1d20 + @fuerza») y la que se tiró («1d20 + 3»). */
  formula: string;
  expression: string;
  modifiers: Modifier[];
  /** Lo que salió en cada término: [[17], [3, 4]]. */
  dice: number[][];
  visibility: OfflineVisibility;
  /** El servidor no la aceptó (ya no tiene acceso, o pasó demasiado tiempo): se vuelve a probar cada tanto. */
  refusedAt?: number;
};

/** Los valores de la ficha con que se tira: sus variables, y sus dados con nombre. */
export type RollValues = {
  variables: Record<string, VariableResult>;
  dice: Record<string, string>;
};
export const noValues: RollValues = { variables: {}, dice: {} };

/** El azar seguro del dispositivo, con 53 bits: ninguna cara sale más que otra de forma que se note. */
export const secureRandom: Rng = () => {
  const [high = 0, low = 0] = crypto.getRandomValues(new Uint32Array(2));
  return ((high >>> 5) * 2 ** 26 + (low >>> 6)) / 2 ** 53;
};

export type Rolled = Pick<OfflineRoll, "expression" | "dice">;

/** Tira una fórmula con el mismo motor que usa la web para leer las tiradas. */
export function rollOffline(
  formula: string,
  values: RollValues,
  modifiers: readonly Modifier[],
  rng: Rng = secureRandom,
): Result<Rolled> {
  const expression = rollExpression(formula, values, modifiers);
  if (!expression.ok) return expression;
  const result = rollFormula(expression.value, { rng });
  if (!result.ok) return result;
  if (result.value.terms.length === 0) return fail("dice", "Falta al menos un dado, como 1d20.");
  return ok({
    expression: expression.value,
    dice: result.value.terms.map((term) => term.dice.map((die) => die.value)),
  });
}

/** El total y el desglose de una tirada ya hecha. */
export function resultOf({ expression, dice }: Rolled): RollResult | null {
  const result = rollFormula(expression, { rolled: dice });
  return result.ok ? result.value : null;
}

export type RollsStore = RowStore<OfflineRoll>;
export const deviceRolls: RollsStore = rowStore(ROLLS_DB, "tiradas");

/** Las de esta cuenta, en el orden en que se tiraron. */
export const listRolls = (
  account: string,
  store: RollsStore = deviceRolls,
): Promise<OfflineRoll[]> =>
  store.run("readonly", async (rows) =>
    (await rows.all())
      .filter((row) => row.account === account)
      .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id)),
  );

export const keepRoll = (row: OfflineRoll, store: RollsStore = deviceRolls) =>
  store.run("readwrite", (rows) => rows.put(row));

export const dropRolls = (ids: readonly string[], store: RollsStore = deviceRolls) =>
  store.run("readwrite", async (rows) => {
    for (const id of ids) await rows.delete(id);
  });
