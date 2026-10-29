import { describe, expect, it } from "vitest";
import { evaluate, LOCKED } from "./evaluate";
import { parseFormula, variableKey, variablesOf } from "./parse";

/** Calcula una fórmula con unas variables (sin dados). */
function calc(formula: string, variables: Record<string, number | typeof LOCKED> = {}) {
  const parsed = parseFormula(formula);
  if (!parsed.ok) return parsed;
  return evaluate(parsed.value, { variable: (name) => variables[name] });
}
const value = (formula: string, variables: Record<string, number | typeof LOCKED> = {}) => {
  const result = calc(formula, variables);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};
const errorOf = (formula: string, variables: Record<string, number> = {}) => {
  const result = calc(formula, variables);
  return result.ok ? null : result.error;
};

describe("operaciones", () => {
  it("respeta la precedencia y los paréntesis", () => {
    expect(value("1 + 2 * 3")).toBe(7);
    expect(value("(1 + 2) * 3")).toBe(9);
    expect(value("10 - 4 - 3")).toBe(3);
    expect(value("12 / 3 / 2")).toBe(2);
    expect(value("2 ^ 3 ^ 2")).toBe(512);
    expect(value("-2 ^ 2")).toBe(-4);
    expect(value("2 ^ -1")).toBe(0.5);
    expect(value("+5 - -3")).toBe(8);
  });

  it("acepta los símbolos de verdad y decimales con coma", () => {
    expect(value("6 × 7")).toBe(42);
    expect(value("9 ÷ 3")).toBe(3);
    expect(value("5 − 2")).toBe(3);
    expect(value("1,5 * 2")).toBe(3);
    expect(value("0.25 * 4")).toBe(1);
  });

  it("compara (1 = sí, 0 = no)", () => {
    expect(value("3 > 2")).toBe(1);
    expect(value("3 < 2")).toBe(0);
    expect(value("2 >= 2")).toBe(1);
    expect(value("2 <= 1")).toBe(0);
    expect(value("2 == 2")).toBe(1);
    expect(value("2 = 3")).toBe(0);
    expect(value("2 != 3")).toBe(1);
    expect(value("2 ≤ 2")).toBe(1);
    expect(value("3 ≥ 4")).toBe(0);
    expect(value("3 ≠ 3")).toBe(0);
  });

  it("tiene funciones", () => {
    expect(value("floor(2.7)")).toBe(2);
    expect(value("ceil(2.1)")).toBe(3);
    expect(value("round(2.5)")).toBe(3);
    expect(value("round(-2.5)")).toBe(-3);
    expect(value("abs(-4)")).toBe(4);
    expect(value("min(3, 1, 2)")).toBe(1);
    expect(value("max(3, 1, 2)")).toBe(3);
    expect(value("if(1 > 0, 10, 20)")).toBe(10);
    expect(value("IF(0, 10, 20)")).toBe(20);
  });

  it("el modificador de una característica, como en papel", () => {
    const mod = (fuerza: number) => value("floor((@fuerza - 10) / 2)", { fuerza });
    expect(mod(16)).toBe(3);
    expect(mod(10)).toBe(0);
    expect(mod(7)).toBe(-2);
  });

  it("-0 se muestra como 0", () => {
    expect(Object.is(value("-0"), 0)).toBe(true);
    expect(Object.is(value("ceil(-0.5)"), 0)).toBe(true);
  });
});

describe("variables", () => {
  it("lee @nombre y @{Nombre con espacios}", () => {
    expect(value("@fuerza + 1", { fuerza: 15 })).toBe(16);
    expect(value("@{Verdadera Lealtad} * 2", { verdadera_lealtad: 4 })).toBe(8);
    expect(value("@Fuerza", { fuerza: 3 })).toBe(3);
  });

  it("la clave de una variable es como la de una propiedad", () => {
    expect(variableKey("Año de nacimiento")).toBe("ano_de_nacimiento");
    expect(variableKey("  Verdadera   Lealtad ")).toBe("verdadera_lealtad");
  });

  it("si usa algo oculto, no se calcula (🔒)", () => {
    expect(value("@secreto + 1", { secreto: LOCKED })).toBe(LOCKED);
    // ni siquiera si además dividiría entre cero
    expect(value("@secreto / 0", { secreto: LOCKED })).toBe(LOCKED);
  });

  it("dice qué variables usa", () => {
    const parsed = parseFormula("@a + max(@b, -@a) * floor(@c)");
    expect(parsed.ok && variablesOf(parsed.value).sort()).toEqual(["a", "b", "c"]);
  });

  it("avisa de una variable que no existe", () => {
    expect(errorOf("@nada + 1")).toEqual({
      code: "unknown-variable",
      message: "No existe la variable @nada.",
    });
  });
});

describe("errores con mensaje claro", () => {
  it.each([
    ["", "syntax"],
    ["1 +", "syntax"],
    ["(1 + 2", "syntax"],
    ["1 + 2)", "syntax"],
    ["1 2", "syntax"],
    ["1 + * 2", "syntax"],
    ["floor 2", "syntax"],
    ["floor(1, 2)", "syntax"],
    ["max()", "syntax"],
    ["if(1, 2)", "syntax"],
    ["min(1, 2", "syntax"],
    ["@", "syntax"],
    ["@{", "syntax"],
    ["@{}", "syntax"],
    ["2 $ 3", "syntax"],
    [",", "syntax"],
    ["raiz(4)", "unknown-function"],
    ["2d6 + 1", "dice"],
    ["d20", "dice"],
  ])("«%s» → %s", (formula, code) => {
    expect(errorOf(formula)?.code).toBe(code);
  });

  it("división por cero y potencias imposibles", () => {
    expect(errorOf("1 / 0")).toEqual({ code: "math", message: "No se puede dividir entre cero." });
    expect(errorOf("(-8) ^ 0.5")?.code).toBe("math");
    expect(errorOf("10 ^ 400")?.code).toBe("math");
  });

  it("solo calcula la rama elegida de un if", () => {
    expect(value("if(@x == 0, 0, 10 / @x)", { x: 0 })).toBe(0);
  });

  it("no lee fórmulas absurdamente largas", () => {
    expect(errorOf("1+".repeat(300) + "1")?.code).toBe("syntax");
  });

  it("sin dados en una fórmula de ficha, el evaluador también se niega", () => {
    const parsed = parseFormula("1d6", { dice: true });
    expect(parsed.ok && evaluate(parsed.value, { variable: () => undefined })).toEqual({
      ok: false,
      error: { code: "math", message: "Aquí no se pueden tirar dados." },
    });
  });
});
