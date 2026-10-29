import { describe, expect, it } from "vitest";
import { LOCKED } from "./evaluate";
import { evaluateVariables, evaluateWith } from "./variables";

describe("evaluateVariables", () => {
  it("calcula en el orden correcto, sin importar el orden en que se escriben", () => {
    const results = evaluateVariables({
      ataque: { formula: "@mod_fuerza + @competencia" },
      mod_fuerza: { formula: "floor((@fuerza - 10) / 2)" },
      fuerza: { value: 16 },
      competencia: { value: 2 },
    });
    expect(results.ataque).toEqual({ ok: true, value: 5 });
    expect(results.mod_fuerza).toEqual({ ok: true, value: 3 });
  });

  it("detecta referencias circulares", () => {
    const results = evaluateVariables({
      a: { formula: "@b + 1" },
      b: { formula: "@a + 1" },
      c: { formula: "@c" },
    });
    expect(results.a).toEqual({
      ok: false,
      error: { code: "cycle", message: "Referencia circular: @a → @b → @a." },
    });
    expect(results.b?.ok).toBe(false);
    expect(results.c).toEqual({
      ok: false,
      error: { code: "cycle", message: "Referencia circular: @c → @c." },
    });
  });

  it("una variable que usa otra con error también avisa", () => {
    const results = evaluateVariables({
      mala: { formula: "1 +" },
      usa_mala: { formula: "@mala * 2" },
      nada: { formula: "@inexistente" },
    });
    expect(results.mala?.ok).toBe(false);
    expect(results.usa_mala).toEqual({
      ok: false,
      error: { code: "dependency", message: "Usa @mala, que tiene un error." },
    });
    expect(results.nada).toEqual({
      ok: false,
      error: { code: "unknown-variable", message: "No existe la variable @inexistente." },
    });
  });

  it("el problema propio de una variable se explica igual en quien la usa", () => {
    const results = evaluateVariables({
      carisma: { error: "@carisma no tiene valor." },
      bonus: { formula: "@carisma + 1" },
    });
    const expected = {
      ok: false,
      error: { code: "variable", message: "@carisma no tiene valor." },
    };
    expect(results.carisma).toEqual(expected);
    expect(results.bonus).toEqual(expected);
    expect(evaluateWith("@carisma * 2", results)).toEqual(expected);
  });

  it("lo que depende de algo oculto queda en 🔒", () => {
    const results = evaluateVariables({
      lealtad: { locked: true },
      bonus: { formula: "@lealtad * 2" },
      vida: { value: 10 },
    });
    expect(results.lealtad).toEqual({ ok: true, value: LOCKED });
    expect(results.bonus).toEqual({ ok: true, value: LOCKED });
    expect(results.vida).toEqual({ ok: true, value: 10 });
  });
});

describe("evaluateWith", () => {
  const variables = evaluateVariables({
    fuerza: { value: 14 },
    mala: { formula: "1 / 0" },
    oculta: { locked: true },
  });

  it("calcula un bloque de fórmula con las variables de la página", () => {
    expect(evaluateWith("@fuerza * 2", variables)).toEqual({ ok: true, value: 28 });
    expect(evaluateWith("@oculta + 1", variables)).toEqual({ ok: true, value: LOCKED });
  });

  it("avisa de errores", () => {
    expect(evaluateWith("@mala + 1", variables)).toEqual({
      ok: false,
      error: { code: "dependency", message: "Usa @mala, que tiene un error." },
    });
    expect(evaluateWith("(", variables).ok).toBe(false);
    expect(evaluateWith("@nadie", variables)).toEqual({
      ok: false,
      error: { code: "unknown-variable", message: "No existe la variable @nadie." },
    });
  });
});
