import { describe, expect, it } from "vitest";
import {
  commitOption,
  drawOptions,
  mergeNewSkills,
  PITY_EVERY,
  RANKS,
  createInitialState,
  disableSkills,
  draw,
  nextDrawKind,
  nextSkillId,
  parseCatalog,
  removeSkill,
  upsertSkill,
  parseState,
  poolSummary,
  rankIndex,
  restoreSkills,
  sacrifice,
  type Catalog,
  type Rank,
  type Rng,
  type SessionState,
  type Skill,
} from "./index";

function skill(id: string, rank: Rank): Skill {
  return {
    id,
    name: id,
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
  };
}

/** Catálogo pequeño: `n` habilidades por rango. */
function catalogOf(counts: Partial<Record<Rank, number>>): Catalog {
  return RANKS.flatMap((rank) =>
    Array.from({ length: counts[rank] ?? 0 }, (_, index) => skill(`${rank}-${index + 1}`, rank)),
  );
}

/** rng determinista (mulberry32). */
function seeded(seed: number): Rng {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** rng que devuelve una secuencia fija y luego 0. */
function fixed(...values: number[]): Rng {
  let index = 0;
  return () => values[index++] ?? 0;
}

function mustDraw(catalog: Catalog, state: SessionState, rng: Rng) {
  const result = draw(catalog, state, rng, 1000);
  if (!result.ok) throw new Error(`draw falló: ${result.error.code}`);
  return result.value;
}

const CATALOG = catalogOf({ F: 3, C: 2, S: 1 });
const FULL = catalogOf({ F: 6, E: 5, D: 4, C: 3, B: 3, A: 2, S: 2, SS: 1 });

describe("pity", () => {
  it("las tiradas 1 a 4 dan F–B y la 5ª da D–SS; después el contador vuelve a 0", () => {
    const rng = seeded(7);
    let state = createInitialState();
    for (let round = 0; round < 3; round++) {
      for (let i = 1; i <= PITY_EVERY; i++) {
        const expectedKind = i === PITY_EVERY ? "pity" : "normal";
        expect(nextDrawKind(state)).toBe(expectedKind);
        const { state: next, outcome } = mustDraw(FULL, state, rng);
        expect(outcome.kind).toBe(expectedKind);
        if (expectedKind === "normal")
          expect(rankIndex(outcome.rolledRank)).toBeLessThanOrEqual(rankIndex("B"));
        else expect(rankIndex(outcome.rolledRank)).toBeGreaterThanOrEqual(rankIndex("D"));
        state = restoreSkills(next, [outcome.skill.id]); // se devuelve para no agotar la bolsa en la prueba
        expect(state.pity).toBe(i === PITY_EVERY ? 0 : i);
      }
    }
  });

  it("respeta aproximadamente los pesos de la tabla normal", () => {
    const rng = seeded(42);
    const seen: Record<string, number> = {};
    const state = createInitialState();
    const rolls = 20000;
    for (let i = 0; i < rolls; i++) {
      const { outcome } = mustDraw(FULL, state, rng); // siempre desde pity 0: tabla normal
      seen[outcome.rolledRank] = (seen[outcome.rolledRank] ?? 0) + 1;
    }
    expect((seen.F ?? 0) / rolls).toBeCloseTo(0.4, 1);
    expect((seen.B ?? 0) / rolls).toBeCloseTo(0.04, 1);
    expect(seen.A ?? 0).toBe(0);
  });
});

describe("agotamiento y fallback", () => {
  it("nunca repite una habilidad mientras está en juego", () => {
    const rng = seeded(3);
    let state = createInitialState();
    const drawn = new Set<string>();
    for (let i = 0; i < FULL.length; i++) {
      const { state: next, outcome } = mustDraw(FULL, state, rng);
      expect(drawn.has(outcome.skill.id)).toBe(false);
      drawn.add(outcome.skill.id);
      state = next;
    }
    expect(drawn.size).toBe(FULL.length);
    expect(draw(FULL, state, rng, 0)).toEqual({ ok: false, error: { code: "pool-empty" } });
  });

  it("si el rango sorteado está agotado, baja al inferior más cercano", () => {
    const catalog = catalogOf({ F: 1, E: 1, D: 1, C: 1, B: 1 });
    const state = disableSkills(createInitialState(), ["C-1"], 0);
    // 0.9 cae en C (40+28+18 = 86 → C llega hasta 96)
    const { outcome } = mustDraw(catalog, state, fixed(0.9));
    expect(outcome.rolledRank).toBe("C");
    expect(outcome.rank).toBe("D");
  });

  it("si no hay inferior, sube al superior más cercano", () => {
    const catalog = catalogOf({ F: 1, E: 1, D: 1 });
    const state = disableSkills(createInitialState(), ["F-1"], 0);
    const { outcome } = mustDraw(catalog, state, fixed(0)); // 0 cae en F
    expect(outcome.rolledRank).toBe("F");
    expect(outcome.rank).toBe("E");
  });

  it("si toda la tabla está agotada, usa cualquier rango que quede", () => {
    const catalog = catalogOf({ F: 1, S: 1 });
    const state = disableSkills(createInitialState(), ["F-1"], 0);
    const { outcome } = mustDraw(catalog, state, fixed(0));
    expect(outcome.rank).toBe("S");
  });
});

describe("sacrificio", () => {
  function inPlay(ids: string[]): SessionState {
    return disableSkills(createInitialState(), ids, 0);
  }

  it("devuelve las sacrificadas a la bolsa y asegura un rango superior", () => {
    const rng = seeded(11);
    for (let i = 0; i < 200; i++) {
      const state = inPlay(["D-1", "D-2"]);
      const result = sacrifice(FULL, state, ["D-1", "D-2"], rng, 5);
      if (!result.ok) throw new Error(result.error.code);
      const { state: next, outcome } = result.value;
      expect(rankIndex(outcome.rank)).toBeGreaterThanOrEqual(rankIndex("C"));
      expect(next.out["D-1"]).toBeUndefined();
      expect(next.out["D-2"]).toBeUndefined();
      expect(next.out[outcome.skill.id]?.reason).toBe("drawn");
      expect(next.pity).toBe(state.pity);
      expect(next.history[0]?.sacrificedIds).toEqual(["D-1", "D-2"]);
    }
  });

  it("el piso lo marca la habilidad más baja", () => {
    const result = sacrifice(FULL, inPlay(["F-1", "B-1"]), ["F-1", "B-1"], fixed(0), 0);
    expect(result.ok && result.value.outcome.rank).toBe("E");
  });

  it("no devuelve una de las sacrificadas, ni baja del piso", () => {
    // Solo hay SS-1: sacrificar dos S apunta a SS; si SS-1 ya está en juego no hay objetivo.
    const blocked = inPlay(["S-1", "S-2", "SS-1"]);
    expect(sacrifice(FULL, blocked, ["S-1", "S-2"], fixed(0), 0)).toEqual({
      ok: false,
      error: { code: "sacrifice-no-target" },
    });
    // Sacrificar la única SS junto a una S: el piso es SS y la única SS es la sacrificada.
    const onlySs = inPlay(["S-1", "SS-1"]);
    const result = sacrifice(FULL, onlySs, ["SS-1", "S-1"], fixed(0), 0);
    expect(result.ok).toBe(false);
  });

  it("si el piso está agotado, sube en vez de bajar", () => {
    const state = inPlay(["D-1", "D-2", "C-1", "C-2", "C-3"]);
    const result = sacrifice(FULL, state, ["D-1", "D-2"], fixed(0), 0);
    expect(result.ok && result.value.outcome.rank).toBe("B");
  });

  it("exige 2 o 3 habilidades que estén en juego", () => {
    expect(sacrifice(FULL, inPlay(["D-1"]), ["D-1"], fixed(0), 0).ok).toBe(false);
    expect(sacrifice(FULL, inPlay(["D-1"]), ["D-1", "D-1"], fixed(0), 0).ok).toBe(false);
    const notInPlay = sacrifice(FULL, inPlay(["D-1"]), ["D-1", "D-2"], fixed(0), 0);
    expect(notInPlay).toEqual({
      ok: false,
      error: { code: "sacrifice-not-in-play", skillId: "D-2" },
    });
    const four = ["F-1", "F-2", "F-3", "F-4"];
    expect(sacrifice(FULL, inPlay(four), four, fixed(0), 0).ok).toBe(false);
  });
});

describe("candidatas para elegir", () => {
  it("sortea candidatas distintas sin sacarlas de la bolsa", () => {
    const state = createInitialState();
    const result = drawOptions(FULL, state, 5, seeded(5), 10);
    if (!result.ok) throw new Error("se esperaban candidatas");
    expect(result.value).toHaveLength(5);
    expect(new Set(result.value.map((option) => option.skill.id)).size).toBe(5);
    expect(state.out).toEqual({});
    for (const option of result.value) expect(option.kind).toBe("normal");
  });

  it("solo la elegida sale de la bolsa y avanza el pity una vez", () => {
    const state = createInitialState();
    const result = drawOptions(FULL, state, 3, seeded(9), 10);
    if (!result.ok) throw new Error("se esperaban candidatas");
    const chosen = result.value[1];
    if (!chosen) throw new Error("falta la candidata");
    const next = commitOption(state, chosen, 20);
    expect(Object.keys(next.out)).toEqual([chosen.skill.id]);
    expect(next.pity).toBe(1);
    expect(next.history[0]?.skillId).toBe(chosen.skill.id);
    expect(commitOption(next, chosen, 30)).toBe(next); // repetir la confirmación no cambia nada
  });

  it("reparte menos si la bolsa no alcanza y limita la cantidad a 5", () => {
    const small = catalogOf({ F: 2 });
    const few = drawOptions(small, createInitialState(), 4, seeded(1), 0);
    expect(few.ok && few.value.length).toBe(2);
    const many = drawOptions(FULL, createInitialState(), 9, seeded(1), 0);
    expect(many.ok && many.value.length).toBe(5);
  });
});

describe("gestión", () => {
  it("retirar y devolver habilidades concretas actualiza el resumen de la bolsa", () => {
    let state = disableSkills(createInitialState(), ["F-1", "F-2"], 9);
    expect(state.out["F-1"]).toEqual({ reason: "manual", at: 9 });
    expect(poolSummary(FULL, state)[0]).toEqual({ rank: "F", total: 6, available: 4 });
    state = restoreSkills(state, ["F-1"]);
    expect(poolSummary(FULL, state)[0]?.available).toBe(5);
  });

  it("parseState descarta datos guardados con forma desconocida", () => {
    expect(parseState(null)).toEqual(createInitialState());
    expect(parseState({ version: 2 })).toEqual(createInitialState());
    const saved = mustDraw(FULL, createInitialState(), seeded(1)).state;
    expect(parseState(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });
});

describe("edición del catálogo", () => {
  it("lee listas válidas y rechaza ids repetidos o habilidades sin nombre o rango", () => {
    expect(parseCatalog(CATALOG)?.length).toBe(CATALOG.length);
    expect(parseCatalog([{ id: "a", name: "Uno", rank: "F" }])?.[0]?.tags).toEqual([]);
    expect(parseCatalog([{ id: "a", name: "Uno", rank: "Z" }])).toBeNull();
    expect(parseCatalog([{ id: "a", name: "", rank: "F" }])).toBeNull();
    expect(
      parseCatalog([
        { id: "a", name: "Uno", rank: "F" },
        { id: "a", name: "Dos", rank: "E" },
      ]),
    ).toBeNull();
    expect(parseCatalog("nada")).toBeNull();
  });

  it("guardar reemplaza o añade y deja la lista ordenada por rango; eliminar la quita", () => {
    const first = CATALOG[0];
    if (!first) throw new Error("catálogo vacío");
    const moved = upsertSkill(CATALOG, { ...first, rank: "SS", name: "Cambiada" });
    expect(moved.length).toBe(CATALOG.length);
    expect(moved.find((skill) => skill.id === first.id)?.name).toBe("Cambiada");
    expect(moved.findIndex((skill) => skill.id === first.id)).toBe(
      moved.findIndex((skill) => skill.rank === "SS"),
    );
    const id = nextSkillId(CATALOG);
    expect(CATALOG.some((skill) => skill.id === id)).toBe(false);
    const added = upsertSkill(CATALOG, { ...first, id });
    expect(added.length).toBe(CATALOG.length + 1);
    expect(added.map((skill) => RANKS.indexOf(skill.rank))).toEqual(
      [...added].map((skill) => RANKS.indexOf(skill.rank)).sort((a, b) => a - b),
    );
    expect(removeSkill(added, id).length).toBe(CATALOG.length);
  });

  it("las habilidades nuevas del proyecto se suman a una lista editada sin revivir las borradas", () => {
    const project = [skill("a", "F"), skill("b", "E"), skill("c", "SS"), skill("nueva", "C")];
    const edited = [{ ...skill("a", "F"), name: "Editada" }, skill("c", "SS")]; // "b" fue borrada
    const known = new Set(["a", "b", "c"]);
    const merged = mergeNewSkills(edited, project, known);
    expect(merged.map((item) => item.id)).toEqual(["a", "nueva", "c"]);
    expect(merged[0]?.name).toBe("Editada");
    expect(mergeNewSkills(merged, project, new Set(["a", "b", "c", "nueva"]))).toEqual(merged);
  });
});
