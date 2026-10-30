// Motor de fórmulas (SHEET-03..05, DICE-01..02). Lógica pura: sin React, sin Supabase.
// Convierte un texto como "floor((@fuerza - 10) / 2)" o "4d6kh3 + 2" en un árbol que luego se
// evalúa (evaluate.ts). Fórmulas de ficha y tiradas de dados usan el MISMO lenguaje: los dados
// solo añaden los términos "NdX" (y se permiten solo si se pide `dice: true`).

export const MIN_SIDES = 2;
export const MAX_SIDES = 1000;
/** Como mucho tantos dados en un término (100d6) y en toda la tirada. */
export const MAX_DICE_PER_TERM = 100;
export const MAX_DICE_TOTAL = 500;
/** Una fórmula de más de esto no se lee (protege de textos absurdos). */
export const MAX_FORMULA_LENGTH = 500;

export type BinaryOp = "+" | "-" | "*" | "/" | "^" | "<" | "<=" | ">" | ">=" | "==" | "!=";

/** Un término de dados: `4d6kh3` = 4 dados de 6 caras, quedarse con los 3 más altos. */
export type DiceTerm = {
  count: number;
  sides: number;
  keep: { mode: "highest" | "lowest"; count: number } | null;
};

export type Node =
  | { type: "number"; value: number }
  | { type: "variable"; name: string }
  /** `index`: su posición entre los dados de la fórmula (0, 1, 2…), para reproducir una tirada. */
  | ({ type: "dice"; index: number } & DiceTerm)
  | { type: "negate"; arg: Node }
  | { type: "binary"; op: BinaryOp; left: Node; right: Node }
  | { type: "call"; name: FunctionName; args: Node[] };

export const functionNames = ["floor", "ceil", "round", "min", "max", "abs", "if"] as const;
export type FunctionName = (typeof functionNames)[number];

export type FormulaErrorCode =
  | "syntax"
  | "unknown-function"
  | "unknown-variable"
  | "dice"
  | "math"
  | "cycle"
  | "dependency"
  | "variable"
  | "locked";

/** Un error esperado, con un mensaje para mostrar tal cual en el bloque (SHEET-05). */
export type FormulaError = { code: FormulaErrorCode; message: string };

export type Result<T> = { ok: true; value: T } | { ok: false; error: FormulaError };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = (
  code: FormulaErrorCode,
  message: string,
): { ok: false; error: FormulaError } => ({
  ok: false,
  error: { code, message },
});

/**
 * La clave de una variable a partir de su nombre: "Verdadera Lealtad" → verdadera_lealtad.
 * Es la misma regla que las claves de las propiedades de la Infobox.
 */
export function variableKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

type Token =
  | { kind: "number"; value: number; at: number }
  | { kind: "variable"; name: string; at: number }
  | ({ kind: "dice"; at: number } & DiceTerm)
  | { kind: "name"; name: string; at: number }
  | { kind: "op"; op: BinaryOp; at: number }
  | { kind: "("; at: number }
  | { kind: ")"; at: number }
  | { kind: ","; at: number };

// Símbolos que se aceptan con su equivalente (× ÷ − ≤ ≥ ≠ y los de una sola letra)
const SYMBOLS: [string, BinaryOp | "(" | ")" | ","][] = [
  ["<=", "<="],
  [">=", ">="],
  ["==", "=="],
  ["!=", "!="],
  ["≤", "<="],
  ["≥", ">="],
  ["≠", "!="],
  ["+", "+"],
  ["-", "-"],
  ["−", "-"],
  ["*", "*"],
  ["×", "*"],
  ["/", "/"],
  ["÷", "/"],
  ["^", "^"],
  ["<", "<"],
  [">", ">"],
  ["=", "=="],
  ["(", "("],
  [")", ")"],
  [",", ","],
];

const DICE = /^(\d*)[dD](\d+)(?:[kK]([hHlL])(\d+))?/;
const NUMBER = /^\d+(?:[.,]\d+)?/;
const NAME = /^[\p{L}_][\p{L}\p{N}_]*/u;

function tokenize(text: string, dice: boolean): Result<Token[]> {
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const space = /^\s+/.exec(rest);
    if (space) {
      i += space[0].length;
      continue;
    }
    const diceMatch = DICE.exec(rest);
    if (diceMatch && !dice) {
      return fail("dice", "Aquí no se pueden tirar dados: es una fórmula de ficha.");
    }
    if (diceMatch) {
      const count = diceMatch[1] === "" ? 1 : Number(diceMatch[1]);
      const sides = Number(diceMatch[2]);
      const keepMode = diceMatch[3]?.toLowerCase();
      tokens.push({
        kind: "dice",
        count,
        sides,
        keep: keepMode
          ? { mode: keepMode === "h" ? "highest" : "lowest", count: Number(diceMatch[4]) }
          : null,
        at: i,
      });
      i += diceMatch[0].length;
      continue;
    }
    const number = NUMBER.exec(rest);
    if (number) {
      tokens.push({ kind: "number", value: Number(number[0].replace(",", ".")), at: i });
      i += number[0].length;
      continue;
    }
    if (rest.startsWith("@{")) {
      const end = rest.indexOf("}");
      const name = end > 2 ? rest.slice(2, end).trim() : "";
      if (!name) return fail("syntax", "Falta cerrar el nombre de la variable con }.");
      tokens.push({ kind: "variable", name: variableKey(name), at: i });
      i += end + 1;
      continue;
    }
    if (rest.startsWith("@")) {
      const name = NAME.exec(rest.slice(1));
      if (!name)
        return fail("syntax", "Después de @ va el nombre de una variable (p. ej. @fuerza).");
      tokens.push({ kind: "variable", name: variableKey(name[0]), at: i });
      i += name[0].length + 1;
      continue;
    }
    const word = NAME.exec(rest);
    if (word) {
      tokens.push({ kind: "name", name: word[0].toLowerCase(), at: i });
      i += word[0].length;
      continue;
    }
    const symbol = SYMBOLS.find(([written]) => rest.startsWith(written));
    if (symbol) {
      const [written, meaning] = symbol;
      tokens.push(
        meaning === "(" || meaning === ")" || meaning === ","
          ? { kind: meaning, at: i }
          : { kind: "op", op: meaning, at: i },
      );
      i += written.length;
      continue;
    }
    return fail("syntax", `No entiendo «${rest[0]}» (posición ${i + 1}).`);
  }
  return ok(tokens);
}

/** Comprueba un término de dados: 2–1000 caras, 1–100 dados, quedarse con 1..N. */
function checkDice(term: DiceTerm): Result<DiceTerm> {
  const notation = `${term.count}d${term.sides}`;
  if (term.count < 1) return fail("dice", `«${notation}»: hay que tirar al menos un dado.`);
  if (term.count > MAX_DICE_PER_TERM) {
    return fail("dice", `«${notation}»: como mucho ${MAX_DICE_PER_TERM} dados de una vez.`);
  }
  if (term.sides < MIN_SIDES || term.sides > MAX_SIDES) {
    return fail("dice", `«${notation}»: un dado tiene entre ${MIN_SIDES} y ${MAX_SIDES} caras.`);
  }
  if (term.keep && (term.keep.count < 1 || term.keep.count > term.count)) {
    return fail("dice", `«${notation}»: solo puedes quedarte con entre 1 y ${term.count} dados.`);
  }
  return ok(term);
}

/** Lee una fórmula. Con `dice: true` también acepta términos de dados (tiradas). */
export function parseFormula(text: string, options: { dice?: boolean } = {}): Result<Node> {
  if (text.length > MAX_FORMULA_LENGTH) {
    return fail("syntax", `La fórmula es demasiado larga (máximo ${MAX_FORMULA_LENGTH} letras).`);
  }
  const lexed = tokenize(text, options.dice === true);
  if (!lexed.ok) return lexed;
  const tokens = lexed.value;
  if (tokens.length === 0) return fail("syntax", "La fórmula está vacía.");

  let pos = 0;
  let totalDice = 0;
  let diceIndex = 0;
  const peek = () => tokens[pos];
  const isOp = (...ops: BinaryOp[]) => {
    const token = peek();
    return token?.kind === "op" && ops.includes(token.op);
  };
  const where = () => {
    const token = peek();
    return token ? ` (posición ${token.at + 1})` : " (al final)";
  };

  // Precedencia, de menor a mayor: comparación < suma/resta < producto/división < signo < potencia
  function comparison(): Result<Node> {
    const left = additive();
    if (!left.ok) return left;
    if (isOp("<", "<=", ">", ">=", "==", "!=")) {
      const token = tokens[pos++] as Extract<Token, { kind: "op" }>;
      const right = additive();
      if (!right.ok) return right;
      return ok({ type: "binary", op: token.op, left: left.value, right: right.value });
    }
    return left;
  }

  function additive(): Result<Node> {
    const first = multiplicative();
    if (!first.ok) return first;
    let node = first.value;
    while (isOp("+", "-")) {
      const token = tokens[pos++] as Extract<Token, { kind: "op" }>;
      const right = multiplicative();
      if (!right.ok) return right;
      node = { type: "binary", op: token.op, left: node, right: right.value };
    }
    return ok(node);
  }

  function multiplicative(): Result<Node> {
    const first = unary();
    if (!first.ok) return first;
    let node = first.value;
    while (isOp("*", "/")) {
      const token = tokens[pos++] as Extract<Token, { kind: "op" }>;
      const right = unary();
      if (!right.ok) return right;
      node = { type: "binary", op: token.op, left: node, right: right.value };
    }
    return ok(node);
  }

  function unary(): Result<Node> {
    if (isOp("-", "+")) {
      const token = tokens[pos++] as Extract<Token, { kind: "op" }>;
      const arg = unary();
      if (!arg.ok) return arg;
      return token.op === "-" ? ok({ type: "negate", arg: arg.value }) : arg;
    }
    return power();
  }

  function power(): Result<Node> {
    const base = primary();
    if (!base.ok) return base;
    if (isOp("^")) {
      pos += 1;
      const exponent = unary(); // 2^-1 y 2^3^2 = 2^(3^2)
      if (!exponent.ok) return exponent;
      return ok({ type: "binary", op: "^", left: base.value, right: exponent.value });
    }
    return base;
  }

  function primary(): Result<Node> {
    const token = peek();
    if (!token)
      return fail("syntax", "La fórmula termina de golpe: falta un número o una variable.");
    pos += 1;
    switch (token.kind) {
      case "number":
        return ok({ type: "number", value: token.value });
      case "variable":
        return ok({ type: "variable", name: token.name });
      case "dice": {
        const term = checkDice(token);
        if (!term.ok) return term;
        totalDice += term.value.count;
        if (totalDice > MAX_DICE_TOTAL) {
          return fail("dice", `Como mucho ${MAX_DICE_TOTAL} dados en una tirada.`);
        }
        return ok({ type: "dice", index: diceIndex++, ...term.value });
      }
      case "(": {
        const inner = comparison();
        if (!inner.ok) return inner;
        if (peek()?.kind !== ")") return fail("syntax", `Falta cerrar un paréntesis${where()}.`);
        pos += 1;
        return inner;
      }
      case "name": {
        if (!(functionNames as readonly string[]).includes(token.name)) {
          return fail(
            "unknown-function",
            `No conozco la función «${token.name}». Puedes usar: ${functionNames.join(", ")}.`,
          );
        }
        const name = token.name as FunctionName;
        if (peek()?.kind !== "(") return fail("syntax", `Después de «${name}» va un paréntesis.`);
        pos += 1;
        const args: Node[] = [];
        if (peek()?.kind !== ")") {
          for (;;) {
            const arg = comparison();
            if (!arg.ok) return arg;
            args.push(arg.value);
            if (peek()?.kind === ",") {
              pos += 1;
              continue;
            }
            break;
          }
        }
        if (peek()?.kind !== ")")
          return fail("syntax", `Falta cerrar el paréntesis de «${name}»${where()}.`);
        pos += 1;
        const arity = checkArity(name, args.length);
        return arity ? arity : ok({ type: "call", name, args });
      }
      default:
        return fail("syntax", `Sobra un símbolo (posición ${token.at + 1}).`);
    }
  }

  const tree = comparison();
  if (!tree.ok) return tree;
  if (pos < tokens.length) return fail("syntax", `Sobra algo al final${where()}.`);
  return tree;
}

function checkArity(name: FunctionName, count: number): { ok: false; error: FormulaError } | null {
  switch (name) {
    case "if":
      return count === 3
        ? null
        : fail("syntax", "«if» necesita 3 cosas: if(condición, si sí, si no).");
    case "min":
    case "max":
      return count >= 1 ? null : fail("syntax", `«${name}» necesita al menos un valor.`);
    default:
      return count === 1 ? null : fail("syntax", `«${name}» necesita exactamente un valor.`);
  }
}

/** Las variables que usa una fórmula (para el grafo de dependencias). */
export function variablesOf(node: Node): string[] {
  const found = new Set<string>();
  const walk = (current: Node) => {
    switch (current.type) {
      case "variable":
        found.add(current.name);
        break;
      case "negate":
        walk(current.arg);
        break;
      case "binary":
        walk(current.left);
        walk(current.right);
        break;
      case "call":
        current.args.forEach(walk);
        break;
      case "number":
      case "dice":
        break;
    }
  };
  walk(node);
  return [...found];
}

/** Los términos de dados de una fórmula ya leída, en el orden en que aparecen. */
export function diceTermsOf(node: Node): DiceTerm[] {
  switch (node.type) {
    case "dice":
      return [{ count: node.count, sides: node.sides, keep: node.keep }];
    case "negate":
      return diceTermsOf(node.arg);
    case "binary":
      return [...diceTermsOf(node.left), ...diceTermsOf(node.right)];
    case "call":
      return node.args.flatMap(diceTermsOf);
    default:
      return [];
  }
}
