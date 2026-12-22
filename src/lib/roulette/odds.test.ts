import { describe, expect, it } from "vitest";
import {
  DEFAULT_ODDS,
  NORMAL_TABLE,
  PITY_TABLE,
  RANKS,
  createInitialState,
  disableSkills,
  draw,
  drawOptions,
  nextDrawKind,
  nextEligibleRanks,
  parseOdds,
  parseState,
  percents,
  rankIndex,
  restoreSkills,
  sacrifice,
  type Catalog,
  type OddsConfig,
  type Rank,
  type Rng,
  type SessionState,
  type Skill,
} from "./index";

function seeded(seed: number): Rng {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catalogOf(counts: Partial<Record<Rank, number>>): Catalog {
  return RANKS.flatMap((rank) =>
    Array.from({ length: counts[rank] ?? 0 }, (_, i): Skill => ({
      id: `${rank}-${i}`,
      name: `${rank}-${i}`,
      rank,
      actionType: "",
      cost: "",
      cooldown: "",
      range: "",
      duration: "",
      tags: [],
      requirements: "",
      description: "",
      effect: "",
    })),
  );
}

const FULL = catalogOf({ F: 6, E: 5, D: 4, C: 3, B: 3, A: 2, S: 2, SS: 1 });

function custom(patch: Partial<OddsConfig>): OddsConfig {
  return { ...DEFAULT_ODDS, ...patch };
}

describe("probabilidades predeterminadas", () => {
  it("son las de siempre", () => {
    expect(DEFAULT_ODDS.tables.normal).toEqual(NORMAL_TABLE);
    expect(DEFAULT_ODDS.tables.pity).toEqual(PITY_TABLE);
    expect(DEFAULT_ODDS.pityEvery).toBe(5);
  });

  it("tirar sin opciones da exactamente lo mismo que tirar con las predeterminadas", () => {
    let a: SessionState = createInitialState();
    let b: SessionState = createInitialState();
    const rngA = seeded(42);
    const rngB = seeded(42);
    for (let i = 0; i < 12; i++) {
      const ra = draw(FULL, a, rngA, 1000);
      const rb = draw(FULL, b, rngB, 1000, { odds: DEFAULT_ODDS, table: null });
      if (!ra.ok || !rb.ok) throw new Error("tirada fallida");
      expect(rb.value).toEqual(ra.value);
      a = ra.value.state;
      b = rb.value.state;
    }
  });
});

describe("cada cuántas tiradas toca la Pity", () => {
  it("con 3, la tercera tirada es Pity y el contador vuelve a 0", () => {
    const odds = custom({ pityEvery: 3 });
    let state = createInitialState();
    const kinds: string[] = [];
    const rng = seeded(3);
    for (let i = 0; i < 6; i++) {
      const result = draw(FULL, state, rng, 1000, { odds });
      if (!result.ok) throw new Error("tirada fallida");
      kinds.push(result.value.outcome.kind);
      state = restoreSkills(result.value.state, [result.value.outcome.skill.id]);
    }
    expect(kinds).toEqual(["normal", "normal", "pity", "normal", "normal", "pity"]);
  });

  it("si se baja el número con el contador más alto, la próxima es Pity", () => {
    const state: SessionState = { ...createInitialState(), pity: 7 };
    expect(nextDrawKind(state, custom({ pityEvery: 4 }))).toBe("pity");
    expect(nextDrawKind(state, custom({ pityEvery: 10 }))).toBe("normal");
  });

  it("el contador guardado no se recorta al recargar si la Pity toca cada más de 5", () => {
    expect(parseState({ version: 1, pity: 12, out: {}, history: [] }).pity).toBe(12);
    expect(parseState({ version: 1, pity: 99, out: {}, history: [] }).pity).toBe(19);
  });
});

describe("tablas extra", () => {
  const odds = custom({
    tables: { ...DEFAULT_ODDS.tables, extra1: { A: 1, S: 1 } },
    names: { extra1: "Cofre del jefe", extra2: "Extra 2" },
    countsForPity: { extra1: false, extra2: false },
  });

  it("salen solo rangos de la tabla, con su nombre, y no tocan el contador de la Pity", () => {
    let state: SessionState = { ...createInitialState(), pity: 2 };
    const rng = seeded(9);
    for (let i = 0; i < 20; i++) {
      const result = draw(FULL, state, rng, 1000, { odds, table: "extra1" });
      if (!result.ok) throw new Error("tirada fallida");
      const { outcome, state: next } = result.value;
      expect(outcome.kind).toBe("extra");
      expect(["A", "S"]).toContain(outcome.rank);
      expect(outcome.eligibleRanks).toEqual(["A", "S"]);
      expect(outcome.tableName).toBe("Cofre del jefe");
      expect(next.pity).toBe(2);
      expect(next.history[0]?.tableName).toBe("Cofre del jefe");
      state = restoreSkills(next, [outcome.skill.id]);
    }
  });

  it("aunque toque la Pity, si se eligió una extra se tira con la extra y la Pity sigue pendiente", () => {
    const state: SessionState = { ...createInitialState(), pity: 4 };
    const result = draw(FULL, state, seeded(1), 1000, { odds, table: "extra1" });
    if (!result.ok) throw new Error("tirada fallida");
    expect(result.value.outcome.kind).toBe("extra");
    expect(nextDrawKind(result.value.state, odds)).toBe("pity");
  });

  it("si la tabla extra está agotada, cae al rango disponible más cercano", () => {
    const state = disableSkills(createInitialState(), ["A-0", "A-1", "S-0", "S-1"], 1);
    const result = draw(FULL, state, seeded(5), 1000, { odds, table: "extra1" });
    if (!result.ok) throw new Error("tirada fallida");
    expect(["B", "SS"]).toContain(result.value.outcome.rank);
  });

  it("el modo de cartas reparte con la tabla extra", () => {
    const result = drawOptions(FULL, createInitialState(), 3, seeded(2), 1000, {
      odds,
      table: "extra1",
    });
    if (!result.ok) throw new Error("reparto fallido");
    for (const option of result.value) {
      expect(option.kind).toBe("extra");
      expect(rankIndex(option.rank)).toBeGreaterThanOrEqual(rankIndex("A"));
    }
  });

  it("si la tabla cuenta para la Pity, cada tirada suma 1 y al llegar le toca la Pity", () => {
    const counting = { ...odds, countsForPity: { extra1: true, extra2: false } };
    let state = createInitialState();
    const rng = seeded(11);
    for (let i = 0; i < 4; i++) {
      const result = draw(FULL, state, rng, 1000, { odds: counting, table: "extra1" });
      if (!result.ok) throw new Error("tirada fallida");
      state = restoreSkills(result.value.state, [result.value.outcome.skill.id]);
    }
    expect(state.pity).toBe(4);
    expect(nextDrawKind(state, counting)).toBe("pity");
    const pity = draw(FULL, state, rng, 1000, { odds: counting });
    if (!pity.ok) throw new Error("tirada fallida");
    expect(pity.value.outcome.kind).toBe("pity");
    expect(pity.value.state.pity).toBe(0);
  });

  it("con la Pity pendiente, una extra que cuenta no la gasta: sigue pendiente", () => {
    const counting = { ...odds, countsForPity: { extra1: true, extra2: false } };
    const state: SessionState = { ...createInitialState(), pity: 19 };
    const result = draw(FULL, state, seeded(6), 1000, { odds: counting, table: "extra1" });
    if (!result.ok) throw new Error("tirada fallida");
    expect(result.value.state.pity).toBe(19);
    expect(nextDrawKind(result.value.state, counting)).toBe("pity");
  });

  it("de fábrica la Extra 1 cuenta para la Pity y la Extra 2 no", () => {
    expect(DEFAULT_ODDS.countsForPity).toEqual({ extra1: true, extra2: false });
    expect(parseOdds({ tables: {} }).countsForPity).toEqual({ extra1: true, extra2: false });
    expect(parseOdds({ countsForPity: { extra1: false, extra2: "sí" } }).countsForPity).toEqual({
      extra1: false,
      extra2: false,
    });
  });

  it("los modos visuales atenúan según la tabla elegida", () => {
    expect(nextEligibleRanks(createInitialState(), { odds, table: "extra1" })).toEqual(["A", "S"]);
    expect(nextEligibleRanks(createInitialState(), { odds })).toEqual(["F", "E", "D", "C", "B"]);
  });
});

describe("Forja con pesos editados", () => {
  it("con todo el peso en piso +2, sube dos rangos sobre el piso", () => {
    const odds = custom({ sacrificeWeights: { 2: [0, 0, 1], 3: [0, 0, 1] } });
    const state = disableSkills(createInitialState(), ["F-0", "F-1"], 1);
    const result = sacrifice(FULL, state, ["F-0", "F-1"], seeded(4), 1000, odds);
    if (!result.ok) throw new Error("forja fallida");
    expect(result.value.outcome.rolledRank).toBe("C"); // piso E (+1 sobre F) y dos más
  });
});

describe("leer probabilidades guardadas", () => {
  it("lo que no se entiende vuelve al valor original, campo a campo", () => {
    expect(parseOdds(null)).toEqual(DEFAULT_ODDS);
    const parsed = parseOdds({
      tables: { normal: { F: 1, E: -3 }, pity: { SS: 5 }, extra1: { A: 0 }, extra2: "x" },
      names: { extra1: "  Cofre  ", extra2: "" },
      pityEvery: 50,
      sacrificeWeights: { 2: [1, 1, 1], 3: [0, 0] },
    });
    expect(parsed.tables.normal).toEqual(DEFAULT_ODDS.tables.normal); // peso negativo
    expect(parsed.tables.pity).toEqual({ SS: 5 });
    expect(parsed.tables.extra1).toEqual(DEFAULT_ODDS.tables.extra1); // ningún rango puede salir
    expect(parsed.tables.extra2).toEqual(DEFAULT_ODDS.tables.extra2);
    expect(parsed.names).toEqual({ extra1: "Cofre", extra2: "Extra 2" });
    expect(parsed.pityEvery).toBe(DEFAULT_ODDS.pityEvery);
    expect(parsed.sacrificeWeights[2]).toEqual([1, 1, 1]);
    expect(parsed.sacrificeWeights[3]).toEqual(DEFAULT_ODDS.sacrificeWeights[3]);
  });

  it("una configuración guardada y vuelta a leer queda igual", () => {
    const odds = custom({ pityEvery: 8, names: { extra1: "Cofre", extra2: "Tesoro" } });
    expect(parseOdds(JSON.parse(JSON.stringify(odds)))).toEqual(odds);
  });

  it("los porcentajes suman 100 y aceptan total 0", () => {
    expect(percents([40, 28, 18, 10, 4])).toEqual([40, 28, 18, 10, 4]);
    expect(percents([1, 1, 1])).toEqual([33.3, 33.3, 33.3]);
    expect(percents([0, 0])).toEqual([0, 0]);
  });
});
