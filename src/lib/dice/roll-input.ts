import { LOCKED } from "@/engines/formula/evaluate";
import { fail, ok, parseFormula, type Result, variableKey } from "@/engines/formula/parse";
import type { VariableResult } from "@/engines/formula/variables";

// Preparar una tirada antes de mandarla a tirar (F5.3): poner los valores de la ficha en lugar
// de @fuerza (SHEET-09) y aplicar los modificadores del micro-panel (DICE-04) sin tocar la
// fórmula original. Lo usa también la app sin conexión (T6d), que no carga zod: por eso no hay ninguno acá.

/** Un modificador al vuelo: +N, ×N (con etiqueta opcional), ventaja o desventaja (dados extra). Sus topes: modifier-schema.ts. */
export type Modifier =
  | { op: "+" | "*"; value: number; label?: string | undefined }
  | { op: "adv" | "dis"; value: number };

/** Quién ve una tirada: toda la partida, el que tira y el GM, o solo el GM (secreta). */
export const rollVisibilities = ["all", "private", "gm"] as const;
export type RollVisibility = (typeof rollVisibilities)[number];

/** Si nadie eligió quién ve la tirada: las del GM son secretas; las de un jugador las ve la partida. */
export const defaultVisibility = (isGm: boolean): RollVisibility => (isGm ? "gm" : "all");

const VARIABLE = /@\{([^}]*)\}|@([\p{L}_][\p{L}\p{N}_]*)/gu;
// Un término de dados que no esté pegado a una palabra (como lo lee el motor y la base)
const FIRST_DICE = /(^|[^\p{L}\p{N}_@])(\d*)[dD](\d+)(?:[kK]([hHlL])(\d+))?/u;

/** "D34" → "1d34"; una tirada con más términos va entre paréntesis ("(2d6 + 1)"). */
function diceTerm(notation: string): string {
  const text = notation.trim().replace(/(^|[^\p{L}\p{N}_@])[dD](\d+)/gu, "$11d$2");
  return /^\d+d\d+(k[hl]\d+)?$/i.test(text) ? text : `(${text})`;
}

/**
 * Cambia @fuerza por su valor, y @dado por su tirada (`dice`: los dados de una ficha). Si alguna
 * está oculta (🔒), no existe o tiene un error, no se tira.
 */
export function resolveVariables(
  formula: string,
  variables: Record<string, VariableResult>,
  dice: Record<string, string> = {},
): Result<string> {
  let problem: ReturnType<typeof fail> | null = null;
  const text = formula.replace(VARIABLE, (written, braced?: string, bare?: string) => {
    const name = variableKey(braced ?? bare ?? "");
    const value = variables[name];
    if (problem) return written;
    const notation = dice[name];
    if (!value && notation) {
      const resolved = resolveVariables(notation, variables);
      if (resolved.ok) return diceTerm(resolved.value);
      problem = resolved;
    } else if (!value) problem = fail("unknown-variable", `No existe la variable @${name}.`);
    else if (!value.ok) problem = value;
    else if (value.value === LOCKED) {
      problem = fail("locked", "Esta tirada usa un valor que no puedes ver.");
    } else return value.value < 0 ? `(${value.value})` : String(value.value);
    return written;
  });
  return problem ?? ok(text);
}

/**
 * Aplica los modificadores a una fórmula ya resuelta. La ventaja/desventaja va al primer dado
 * ("1d20" con ventaja → "2d20kh1"); luego +N y ×N en el orden en que se eligieron.
 */
export function applyModifiers(expression: string, modifiers: readonly Modifier[]): Result<string> {
  let text = expression.trim();
  for (const modifier of modifiers) {
    if (modifier.op !== "adv" && modifier.op !== "dis") continue;
    const match = FIRST_DICE.exec(text);
    if (!match) return fail("dice", "No hay ningún dado al que dar ventaja o desventaja.");
    const [whole, before = "", count = "", sides = ""] = match;
    const rolled = count === "" ? 1 : Number(count);
    const keep = match[5] ? Number(match[5]) : rolled;
    const term = `${rolled + modifier.value}d${sides}k${modifier.op === "adv" ? "h" : "l"}${keep}`;
    text = text.slice(0, match.index) + before + term + text.slice(match.index + whole.length);
  }
  for (const modifier of modifiers) {
    if (modifier.op === "+") {
      text = `${text} ${modifier.value < 0 ? "-" : "+"} ${Math.abs(modifier.value)}`;
    } else if (modifier.op === "*") {
      text = `(${text}) * ${modifier.value}`;
    }
  }
  return ok(text);
}

/** De la fórmula escrita a la que se tira: con los valores puestos, los modificadores aplicados y comprobada. */
export function rollExpression(
  formula: string,
  values: { variables: Record<string, VariableResult>; dice: Record<string, string> },
  modifiers: readonly Modifier[],
): Result<string> {
  const resolved = resolveVariables(formula, values.variables, values.dice);
  if (!resolved.ok) return resolved;
  const modified = applyModifiers(resolved.value, modifiers);
  if (!modified.ok) return modified;
  const read = parseFormula(modified.value, { dice: true });
  return read.ok ? modified : read;
}

/** Un modificador en palabras, para el registro: "+3 ventaja táctica", "×2 crítico", "Ventaja (+1 dado)". */
export function describeModifier(modifier: Modifier): string {
  switch (modifier.op) {
    case "+":
      return `${modifier.value < 0 ? "−" : "+"}${Math.abs(modifier.value)}${
        modifier.label ? ` ${modifier.label}` : ""
      }`;
    case "*":
      return `×${modifier.value}${modifier.label ? ` ${modifier.label}` : ""}`;
    case "adv":
    case "dis":
      return `${modifier.op === "adv" ? "Ventaja" : "Desventaja"} (+${modifier.value} ${
        modifier.value === 1 ? "dado" : "dados"
      })`;
  }
}

/** Botones rápidos de la bandeja (DICE-01). */
export const quickDice = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 100] as const;
