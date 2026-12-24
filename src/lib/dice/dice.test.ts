import { describe, expect, it } from "vitest";
import { LOCKED } from "@/engines/formula/evaluate";
import { groupBySession, rollAuthor, type RollRow, sessionName, toRollEntry } from "./log";
import { applyModifiers, describeModifier, resolveVariables } from "./roll-input";

const variables = {
  fuerza: { ok: true as const, value: 3 },
  penalizacion: { ok: true as const, value: -2 },
  verdadera_lealtad: { ok: true as const, value: 5 },
  secreto: { ok: true as const, value: LOCKED },
  mala: {
    ok: false as const,
    error: { code: "math" as const, message: "No se puede dividir entre cero." },
  },
};

describe("resolveVariables", () => {
  it("pone los valores de la ficha en lugar de @variable", () => {
    expect(resolveVariables("1d20 + @fuerza", variables)).toEqual({ ok: true, value: "1d20 + 3" });
    expect(resolveVariables("1d20 + @Penalizacion", variables)).toEqual({
      ok: true,
      value: "1d20 + (-2)",
    });
    expect(resolveVariables("@{Verdadera Lealtad}d6", variables)).toEqual({
      ok: true,
      value: "5d6",
    });
  });

  it("no tira si una variable está oculta, no existe o tiene un error", () => {
    expect(resolveVariables("1d20 + @secreto", variables)).toEqual({
      ok: false,
      error: { code: "locked", message: "Esta tirada usa un valor que no puedes ver." },
    });
    expect(resolveVariables("1d20 + @destreza", variables)).toEqual({
      ok: false,
      error: { code: "unknown-variable", message: "No existe la variable @destreza." },
    });
    expect(resolveVariables("@mala + @destreza", variables)).toEqual({
      ok: false,
      error: { code: "math", message: "No se puede dividir entre cero." },
    });
  });
});

describe("applyModifiers", () => {
  it("ventaja y desventaja en el primer dado", () => {
    expect(applyModifiers("1d20 + 3", [{ op: "adv", value: 1 }])).toEqual({
      ok: true,
      value: "2d20kh1 + 3",
    });
    expect(applyModifiers("d20+1d6", [{ op: "dis", value: 2 }])).toEqual({
      ok: true,
      value: "3d20kl1+1d6",
    });
    expect(applyModifiers("4d6kh3", [{ op: "adv", value: 1 }])).toEqual({
      ok: true,
      value: "5d6kh3",
    });
    expect(applyModifiers("round(2d8)", [{ op: "adv", value: 1 }])).toEqual({
      ok: true,
      value: "round(3d8kh2)",
    });
  });

  it("+N y ×N en orden, sin tocar la fórmula original", () => {
    expect(
      applyModifiers("1d8 + 2", [
        { op: "+", value: 3, label: "ventaja táctica" },
        { op: "*", value: 2, label: "crítico" },
        { op: "+", value: -1 },
      ]),
    ).toEqual({ ok: true, value: "(1d8 + 2 + 3) * 2 - 1" });
  });

  it("sin dados no hay ventaja", () => {
    expect(applyModifiers("5", [{ op: "adv", value: 1 }]).ok).toBe(false);
  });

  it("se describen para el registro", () => {
    expect(describeModifier({ op: "+", value: 3, label: "ventaja táctica" })).toBe(
      "+3 ventaja táctica",
    );
    expect(describeModifier({ op: "+", value: -2 })).toBe("−2");
    expect(describeModifier({ op: "*", value: 2, label: "crítico" })).toBe("×2 crítico");
    expect(describeModifier({ op: "adv", value: 1 })).toBe("Ventaja (+1 dado)");
    expect(describeModifier({ op: "dis", value: 2 })).toBe("Desventaja (+2 dados)");
  });
});

describe("toRollEntry", () => {
  const row: RollRow = {
    id: "r1",
    created_at: "2026-10-30T10:00:00Z",
    session_id: null,
    session_number: null,
    session_title: null,
    player_name: "Ana",
    character_name: "Lyra",
    by_gm: false,
    mine: true,
    secret: false,
    visibility: "all",
    source_label: "Ataque",
    expression: "2d20kh1 + 3",
    original_formula: "1d20 + @fuerza",
    modifiers: [{ op: "adv", value: 1 }, { op: "nada" }],
    dice: [[4, 17]],
  };

  it("calcula el total y el desglose con los dados guardados", () => {
    const entry = toRollEntry(row);
    expect(entry.result?.total).toBe(20);
    expect(entry.modifiers).toEqual(["Ventaja (+1 dado)"]);
    expect(entry.who).toEqual({ player: "Ana", character: "Lyra", gm: false });
  });

  it("la de quien borró su cuenta queda con su personaje, sin nombre", () => {
    expect(rollAuthor(toRollEntry(row).who, "GM")).toBe("Lyra (Ana)");
    expect(rollAuthor(toRollEntry({ ...row, player_name: null }).who, "GM")).toBe("Lyra");
    expect(rollAuthor(toRollEntry({ ...row, by_gm: true }).who, "GM")).toBe("GM");
  });

  it("una tirada secreta del GM no trae nada que calcular", () => {
    const entry = toRollEntry({
      ...row,
      secret: true,
      by_gm: true,
      visibility: "gm",
      source_label: null,
      expression: null,
      modifiers: null,
      dice: null,
    });
    expect(entry.result).toBeNull();
    expect(entry.secret).toBe(true);
    expect(entry.modifiers).toEqual([]);
  });

  it("un aviso de uso trae su mensaje y no tiene dados", () => {
    const entry = toRollEntry({
      ...row,
      kind: "use",
      message: "Lyra usó Bola de fuego",
      undone_at: "2026-10-30T10:05:00Z",
      expression: null,
      modifiers: [],
      dice: null,
    });
    expect(entry.kind).toBe("use");
    expect(entry.message).toBe("Lyra usó Bola de fuego");
    expect(entry.undoneAt).toBe("2026-10-30T10:05:00Z");
    expect(entry.result).toBeNull();
    expect(toRollEntry(row).kind).toBe("roll");
  });

  it("si los dados no cuadran, no inventa un total", () => {
    expect(toRollEntry({ ...row, dice: [[25, 1]] }).result).toBeNull();
    expect(toRollEntry({ ...row, dice: "x" }).result).toBeNull();
  });
});

describe("sesiones de juego en el registro", () => {
  const base: RollRow = {
    id: "r",
    created_at: "2026-10-30T10:00:00Z",
    session_id: null,
    session_number: null,
    session_title: null,
    player_name: "Ana",
    character_name: "Lyra",
    by_gm: false,
    mine: true,
    secret: false,
    visibility: "all",
    source_label: null,
    expression: "1d6",
    original_formula: null,
    modifiers: [],
    dice: [[3]],
  };
  const inSession = (id: string, number: number, title: string | null = null): RollRow => ({
    ...base,
    id: `${id}-${number}`,
    session_id: `s${number}`,
    session_number: number,
    session_title: title,
  });

  it("cada tirada sabe en qué sesión se hizo", () => {
    expect(toRollEntry(inSession("a", 3, "La cripta")).session).toEqual({
      id: "s3",
      number: 3,
      title: "La cripta",
    });
    expect(toRollEntry(base).session).toBeNull();
  });

  it("nombra la sesión con o sin título", () => {
    expect(sessionName({ number: 3, title: "La cripta" })).toBe("Sesión 3: La cripta");
    expect(sessionName({ number: 4, title: null })).toBe("Sesión 4");
  });

  it("agrupa las tiradas seguidas de la misma sesión, sin cambiar el orden", () => {
    const groups = groupBySession(
      [inSession("a", 2), inSession("b", 2), { ...base, id: "fuera" }, inSession("c", 1)].map(
        toRollEntry,
      ),
    );
    expect(groups.map((group) => [group.session?.number ?? null, group.entries.length])).toEqual([
      [2, 2],
      [null, 1],
      [1, 1],
    ]);
    expect(groupBySession([])).toEqual([]);
  });
});
