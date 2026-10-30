import { describe, expect, it } from "vitest";
import { LOCKED } from "../formula/evaluate";
import { describeTerms, notationOf, rollFormula, rollTerm } from "./roll";

/** Un "azar" que devuelve, en orden, los dados que le pidas (para tests). */
function fixed(sides: number, ...values: number[]) {
  let i = 0;
  return () => ((values[i++ % values.length] as number) - 1) / sides + 1e-9;
}

const total = (formula: string, rng: () => number, variables = {}) => {
  const result = rollFormula(formula, { rng, variables });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};

describe("rollFormula", () => {
  it("suma dados distintos y constantes", () => {
    // 2d8 → 3 y 5; 1d14 → 7 (el azar fijo da el mismo valor relativo a cada dado)
    let call = 0;
    const values = [3 / 8, 5 / 8, 7 / 14];
    const rng = () => (values[call++] as number) - 1e-9;
    const result = total("2d8 + 1d14 + 4", rng);
    expect(result.total).toBe(3 + 5 + 7 + 4);
    expect(result.terms.map((term) => term.notation)).toEqual(["2d8", "1d14"]);
  });

  it("d20 es lo mismo que 1d20, y acepta cualquier dado de 2 a 1000 caras", () => {
    expect(total("d20", fixed(20, 17)).total).toBe(17);
    expect(total("1d1000", fixed(1000, 999)).total).toBe(999);
    expect(total("3d2", fixed(2, 2)).total).toBe(6);
  });

  it("ventaja: 2d20kh1 se queda con el más alto", () => {
    const result = total("2d20kh1", fixed(20, 4, 17));
    expect(result.total).toBe(17);
    expect(result.terms[0]?.dice).toEqual([
      { value: 4, kept: false },
      { value: 17, kept: true },
    ]);
  });

  it("desventaja: 2d20kl1 se queda con el más bajo", () => {
    expect(total("2d20kl1", fixed(20, 4, 17)).total).toBe(4);
  });

  it("4d6kh3: tira 4 y suma los 3 mejores (con empates, el primero)", () => {
    const result = total("4d6kh3", fixed(6, 6, 2, 5, 2));
    expect(result.total).toBe(13);
    expect(result.terms[0]?.dice.map((die) => die.kept)).toEqual([true, true, true, false]);
    expect(describeTerms(result.terms)).toBe("4d6kh3 [6, 2, 5, ~2~] = 13");
  });

  it("usa las variables de la ficha y se multiplica", () => {
    expect(total("1d20 + @fuerza", fixed(20, 10), { fuerza: 3 }).total).toBe(13);
    expect(total("(1d8 + 2) × 2", fixed(8, 5)).total).toBe(14);
  });

  it("no tira si usa algo oculto", () => {
    expect(rollFormula("1d20 + @secreto", { variables: { secreto: LOCKED } })).toEqual({
      ok: false,
      error: { code: "locked", message: "Esta tirada usa un valor que no puedes ver." },
    });
  });

  it.each([
    ["0d6", "dice"],
    ["1d0", "dice"],
    ["1d1", "dice"],
    ["1d1001", "dice"],
    ["101d6", "dice"],
    ["3d6kh4", "dice"],
    ["3d6kl0", "dice"],
    ["100d6 + 100d6 + 100d6 + 100d6 + 100d6 + 1d6", "dice"],
    ["1d20 +", "syntax"],
    ["1d20 + @nadie", "unknown-variable"],
  ])("«%s» → error %s", (formula, code) => {
    const result = rollFormula(formula);
    expect(result.ok ? null : result.error.code).toBe(code);
  });

  it("sin azar inyectado usa el de siempre y queda en rango", () => {
    for (let i = 0; i < 200; i++) {
      const result = rollFormula("1d6");
      expect(result.ok && result.value.total).toBeGreaterThanOrEqual(1);
      expect(result.ok && result.value.total).toBeLessThanOrEqual(6);
    }
  });
});

describe("rollTerm y notationOf", () => {
  it("escribe la notación de vuelta", () => {
    expect(notationOf({ count: 4, sides: 6, keep: { mode: "highest", count: 3 } })).toBe("4d6kh3");
    expect(notationOf({ count: 2, sides: 20, keep: { mode: "lowest", count: 1 } })).toBe("2d20kl1");
    expect(notationOf({ count: 1, sides: 20, keep: null })).toBe("1d20");
  });

  it("acepta mayúsculas (2D20KH1)", () => {
    expect(total("2D20KH1", fixed(20, 3, 9)).total).toBe(9);
  });

  it("el subtotal solo suma los dados que cuentan", () => {
    const term = rollTerm(
      { count: 3, sides: 6, keep: { mode: "lowest", count: 2 } },
      fixed(6, 6, 1, 3),
    );
    expect(term.subtotal).toBe(4);
  });
});

describe("reproducir una tirada guardada", () => {
  it("usa los dados que salieron en el servidor, término a término", () => {
    const result = rollFormula("2d20kh1 + 1d6 + 3", { rolled: [[4, 17], [5]] });
    expect(result.ok && result.value.total).toBe(25);
    expect(result.ok && describeTerms(result.value.terms)).toBe(
      "2d20kh1 [~4~, 17] = 17 · 1d6 [5] = 5",
    );
  });

  it("un dado de una rama de if que no se usa no descoloca a los demás", () => {
    const result = rollFormula("if(0, 1d4, 1d8) + 1d6", { rolled: [[2], [7], [3]] });
    expect(result.ok && result.value.total).toBe(10);
  });

  it("si los dados no cuadran con la fórmula, lo dice", () => {
    const wrong = {
      ok: false,
      error: { code: "dice", message: "Esta tirada no cuadra con sus dados." },
    };
    expect(rollFormula("1d20", { rolled: [[21]] })).toEqual(wrong);
    expect(rollFormula("1d20", { rolled: [[3, 4]] })).toEqual(wrong);
    expect(rollFormula("1d20 + 1d6", { rolled: [[3]] })).toEqual(wrong);
    expect(rollFormula("1d20", { rolled: [[2.5]] })).toEqual(wrong);
  });
});
