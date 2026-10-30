import {
  type BinaryOp,
  type DiceTerm,
  fail,
  type FunctionName,
  type Node,
  ok,
  type Result,
} from "./parse";

/** Una variable que el usuario no puede ver: la fórmula no se calcula y se muestra 🔒 (SHEET-07). */
export const LOCKED = "locked" as const;
export type Locked = typeof LOCKED;

export type EvaluateContext = {
  /** El valor de una variable; LOCKED si está oculta; undefined si no existe. */
  variable: (name: string) => number | Locked | undefined;
  /** Tira un término de dados (solo en tiradas). */
  dice?: (term: DiceTerm & { index: number }) => number;
};

/**
 * Calcula una fórmula ya leída. Si usa alguna variable oculta, el resultado es LOCKED (sin
 * calcular nada: ni siquiera se sabría el resto por el resultado).
 */
export function evaluate(node: Node, context: EvaluateContext): Result<number | Locked> {
  // Primero: ¿depende de algo oculto o que no existe? (antes de tirar dados o dividir)
  const missing = checkVariables(node, context);
  if (missing) return missing;
  try {
    const value = compute(node, context);
    if (!Number.isFinite(value))
      return fail("math", "El resultado es demasiado grande para calcularlo.");
    return ok(Object.is(value, -0) ? 0 : value);
  } catch (error) {
    if (error instanceof MathError) return fail("math", error.message);
    throw error;
  }
}

class MathError extends Error {}

function checkVariables(node: Node, context: EvaluateContext): Result<number | Locked> | null {
  let locked = false;
  let unknown: string | null = null;
  const walk = (current: Node) => {
    switch (current.type) {
      case "variable": {
        const value = context.variable(current.name);
        if (value === LOCKED) locked = true;
        else if (value === undefined) unknown ??= current.name;
        break;
      }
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
  if (unknown) return fail("unknown-variable", `No existe la variable @${unknown}.`);
  if (locked) return ok(LOCKED);
  return null;
}

function compute(node: Node, context: EvaluateContext): number {
  switch (node.type) {
    case "number":
      return node.value;
    case "variable":
      // checkVariables ya comprobó que existe y no está oculta
      return context.variable(node.name) as number;
    case "dice":
      if (!context.dice) throw new MathError("Aquí no se pueden tirar dados.");
      return context.dice(node);
    case "negate":
      return -compute(node.arg, context);
    case "binary":
      return binary(node.op, compute(node.left, context), compute(node.right, context));
    case "call":
      return call(node.name, node.args, context);
  }
}

function binary(op: BinaryOp, a: number, b: number): number {
  switch (op) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "*":
      return a * b;
    case "/":
      if (b === 0) throw new MathError("No se puede dividir entre cero.");
      return a / b;
    case "^": {
      const value = a ** b;
      if (Number.isNaN(value))
        throw new MathError("Esa potencia no tiene resultado (p. ej. raíz de un negativo).");
      return value;
    }
    case "<":
      return a < b ? 1 : 0;
    case "<=":
      return a <= b ? 1 : 0;
    case ">":
      return a > b ? 1 : 0;
    case ">=":
      return a >= b ? 1 : 0;
    case "==":
      return a === b ? 1 : 0;
    case "!=":
      return a !== b ? 1 : 0;
  }
}

function call(name: FunctionName, args: Node[], context: EvaluateContext): number {
  if (name === "if") {
    // Solo se calcula la rama elegida (así una división por cero en la otra no molesta)
    const [condition, yes, no] = args as [Node, Node, Node];
    return compute(condition, context) !== 0 ? compute(yes, context) : compute(no, context);
  }
  const values = args.map((arg) => compute(arg, context));
  const first = values[0] as number;
  switch (name) {
    case "floor":
      return Math.floor(first);
    case "ceil":
      return Math.ceil(first);
    case "round":
      // 2.5 → 3 y -2.5 → -3 (se redondea "alejándose del cero", como en papel)
      return Math.sign(first) * Math.round(Math.abs(first));
    case "abs":
      return Math.abs(first);
    case "min":
      return Math.min(...values);
    case "max":
      return Math.max(...values);
  }
}
