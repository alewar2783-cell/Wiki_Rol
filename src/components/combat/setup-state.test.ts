import { describe, expect, it } from "vitest";
import { MAX_COMBATANTS, MAX_SIDES } from "@/engines/combat/rolleandou/fight";
import { esCombat } from "@/i18n/combat";
import {
  addAbility,
  addCombatants,
  addSide,
  blankNameProblem,
  type CombatantTemplate,
  flattenSetup,
  initialSetup,
  pruneAttacks,
  removeAbility,
  cannotHurt,
  startsDown,
  toggleAbility,
  updateAbility,
  updateCombatant,
  withPersonality,
  MAX_WHOLE,
  mergeWarnings,
  parseWhole,
} from "./setup-state";
import type { CombatAbility } from "@/engines/combat/ability";
import { EXAMPLE_ABILITIES } from "@/lib/combat/examples";

const ogre: CombatantTemplate = {
  name: "Ogro",
  stats: { v: "1d6", precision: "", f: "1d8", dmg: "1d10", dmgD: "", dmgM: "" },
  vars: {},
  hp: 30,
  hpMax: 30,
  mana: 0,
  manaMax: 0,
  attacks: ["melee"],
  abilities: [],
  personality: "balanced",
  farOrReady: false,
  canSurrender: true,
};

const counter = () => {
  let n = 0;
  return () => `id-${++n}`;
};

describe("armado de bandos", () => {
  it("las copias no comparten habilidades", () => {
    const ability = EXAMPLE_ABILITIES[0];
    if (!ability) throw new Error("falta el ejemplo");
    const withAbility: CombatantTemplate = {
      ...ogre,
      abilities: [
        {
          id: "a",
          name: ability.name,
          manaCost: 15,
          usesLeft: 2,
          enabled: true,
          combat: ability.combat,
        },
      ],
    };
    const newId = counter();
    const state = initialSetup(newId);
    const next = addCombatants(state, state.sides[0]?.id ?? "", withAbility, 2, newId);
    const [one, two] = next.sides[0]?.combatants ?? [];
    expect(one?.abilities).toEqual(two?.abilities);
    expect(one?.abilities).not.toBe(two?.abilities);
    expect(one?.abilities[0]).not.toBe(two?.abilities[0]);
    expect(one?.abilities[0]?.combat).not.toBe(withAbility.abilities[0]?.combat);
    if (one?.abilities[0]) one.abilities[0].usesLeft = 0;
    expect(two?.abilities[0]?.usesLeft).toBe(2);
    expect(withAbility.abilities[0]?.usesLeft).toBe(2);
  });

  it("empieza con Bando 1 y Bando 2", () => {
    const state = initialSetup(counter());
    expect(state.sides.map((s) => s.name)).toEqual(["Bando 1", "Bando 2"]);
  });

  it("agregar 3 de un modelo da tres combatientes numerados, con id distinto", () => {
    const newId = counter();
    const state = initialSetup(newId);
    const next = addCombatants(state, state.sides[0]?.id ?? "", ogre, 3, newId);
    const added = next.sides[0]?.combatants ?? [];
    expect(added.map((c) => c.name)).toEqual(["Ogro 1", "Ogro 2", "Ogro 3"]);
    expect(new Set(added.map((c) => c.id)).size).toBe(3);
  });

  it("uno solo conserva el nombre sin número", () => {
    const newId = counter();
    const state = initialSetup(newId);
    const next = addCombatants(state, state.sides[0]?.id ?? "", ogre, 1, newId);
    expect(next.sides[0]?.combatants[0]?.name).toBe("Ogro");
  });

  it("el séptimo bando no se puede agregar", () => {
    const newId = counter();
    let state = initialSetup(newId);
    for (let i = 0; i < MAX_SIDES + 4; i++) state = addSide(state, newId);
    expect(state.sides).toHaveLength(MAX_SIDES);
  });

  it("la lista para el motor lleva el índice del bando en side", () => {
    const newId = counter();
    let state = initialSetup(newId);
    state = addCombatants(state, state.sides[0]?.id ?? "", ogre, 1, newId);
    state = addCombatants(state, state.sides[1]?.id ?? "", { ...ogre, name: "Elfa" }, 2, newId);
    expect(flattenSetup(state).map((c) => [c.name, c.side])).toEqual([
      ["Ogro", 0],
      ["Elfa 1", 1],
      ["Elfa 2", 1],
    ]);
  });

  it("no pasa del tope de combatientes", () => {
    const newId = counter();
    const state = initialSetup(newId);
    const next = addCombatants(state, state.sides[0]?.id ?? "", ogre, 100, newId);
    expect(flattenSetup(next)).toHaveLength(MAX_COMBATANTS);
  });

  it("el bando nuevo toma el primer «Bando N» libre", () => {
    const newId = counter();
    let state = addSide(initialSetup(newId), newId);
    state = { sides: state.sides.filter((side) => side.name !== "Bando 2") };
    state = addSide(state, newId);
    expect(state.sides.map((side) => side.name)).toEqual(["Bando 1", "Bando 3", "Bando 2"]);
  });

  it("dos lotes del mismo modelo no repiten nombres", () => {
    const newId = counter();
    let state = initialSetup(newId);
    state = addCombatants(state, state.sides[0]?.id ?? "", ogre, 3, newId);
    state = addCombatants(state, state.sides[1]?.id ?? "", ogre, 3, newId);
    expect(flattenSetup(state).map((c) => c.name)).toEqual([
      "Ogro 1",
      "Ogro 2",
      "Ogro 3",
      "Ogro 4",
      "Ogro 5",
      "Ogro 6",
    ]);
  });

  it("un suelto y después un lote siguen siendo únicos", () => {
    const newId = counter();
    let state = initialSetup(newId);
    state = addCombatants(state, state.sides[0]?.id ?? "", ogre, 1, newId);
    state = addCombatants(state, state.sides[0]?.id ?? "", ogre, 2, newId);
    state = addCombatants(state, state.sides[1]?.id ?? "", ogre, 1, newId);
    expect(flattenSetup(state).map((c) => c.name)).toEqual(["Ogro", "Ogro 1", "Ogro 2", "Ogro 3"]);
  });

  it("un ataque al que le vacían el dado sale de attacks y de la lista aplanada", () => {
    const newId = counter();
    let state = initialSetup(newId);
    state = addCombatants(state, state.sides[0]?.id ?? "", ogre, 1, newId);
    const original = state.sides[0]?.combatants[0];
    if (!original) throw new Error("falta el combatiente");
    expect(pruneAttacks(original).attacks).toEqual(["melee"]);
    const broken = { ...original, stats: { ...original.stats, dmg: "" } };
    expect(pruneAttacks(broken).attacks).toEqual([]);
    state = updateCombatant(state, broken);
    expect(flattenSetup(state)[0]?.attacks).toEqual([]);
  });

  it("Berserker apaga «Puede rendirse»", () => {
    const base = { ...ogre, id: "x", side: 0 };
    expect(withPersonality(base, "berserker").canSurrender).toBe(false);
    expect(withPersonality(base, "cautious").canSurrender).toBe(true);
  });
});

describe("avisos del armado", () => {
  it("un nombre vacío o en blanco bloquea; con nombres no", () => {
    const base = initialSetup(counter());
    const ok = addCombatants(base, base.sides[0]?.id ?? "", ogre, 1, counter());
    expect(blankNameProblem(ok)).toBeNull();
    for (const name of ["", "   "]) {
      const first = ok.sides[0]?.combatants[0];
      if (!first) throw new Error("falta el combatiente");
      expect(blankNameProblem(updateCombatant(ok, { ...first, name }))).toBe(
        esCombat.setup.blankName,
      );
    }
  });

  it("startsDown avisa con HP 0 o menos", () => {
    const c = { ...ogre, id: "a", side: 0 };
    expect(startsDown({ ...c, hp: 0 })).toBe(true);
    expect(startsDown({ ...c, hp: -3 })).toBe(true);
    expect(startsDown({ ...c, hp: 1 })).toBe(false);
  });

  it("cannotHurt avisa si ningún ataque hace daño y no hay habilidades prendidas", () => {
    const zero = { v: "0", precision: "0", f: "0", dmg: "0", dmgD: "0", dmgM: "0" };
    const c = { ...ogre, id: "a", side: 0, abilities: [], attacks: ["unarmed" as const] };
    expect(cannotHurt({ ...c, stats: zero })).toBe(true);
    expect(cannotHurt({ ...c, attacks: [], stats: zero })).toBe(true);
    expect(cannotHurt({ ...c, stats: { ...zero, f: "1d6" } })).toBe(false);
  });
});

describe("habilidades del combatiente", () => {
  const first = EXAMPLE_ABILITIES[0];
  const second = EXAMPLE_ABILITIES[1];
  if (!first || !second) throw new Error("faltan ejemplos");
  const make = (id: string, name: string): CombatAbility => ({
    id,
    name,
    manaCost: 3,
    usesLeft: null,
    enabled: true,
    combat: first.combat,
  });
  const base = { ...ogre, id: "c", side: 0 };

  it("addAbility suma una copia prendida y no duplica por id", () => {
    const source = { ...make("a", "A"), enabled: false };
    const once = addAbility(base, source);
    expect(once.abilities).toHaveLength(1);
    expect(once.abilities[0]?.enabled).toBe(true);
    expect(once.abilities[0]).not.toBe(source);
    expect(addAbility(once, make("a", "A otra"))).toBe(once);
    expect(addAbility(once, make("b", "B")).abilities.map((a) => a.id)).toEqual(["a", "b"]);
    expect(base.abilities).toHaveLength(0);
  });

  it("toggleAbility invierte solo esa habilidad", () => {
    const c = addAbility(addAbility(base, make("a", "A")), make("b", "B"));
    const off = toggleAbility(c, "a");
    expect(off.abilities.map((a) => a.enabled)).toEqual([false, true]);
    expect(toggleAbility(off, "a").abilities[0]?.enabled).toBe(true);
    expect(c.abilities[0]?.enabled).toBe(true);
  });

  it("removeAbility la quita y deja las demás", () => {
    const c = addAbility(addAbility(base, make("a", "A")), make("b", "B"));
    expect(removeAbility(c, "a").abilities.map((a) => a.id)).toEqual(["b"]);
    expect(removeAbility(c, "zzz").abilities).toHaveLength(2);
  });

  it("updateAbility cambia maná y usos (null = ilimitados)", () => {
    const c = addAbility(base, make("a", "A"));
    const next = updateAbility(updateAbility(c, "a", { manaCost: 7 }), "a", { usesLeft: 2 });
    expect(next.abilities[0]).toMatchObject({ manaCost: 7, usesLeft: 2 });
    expect(updateAbility(next, "a", { usesLeft: null }).abilities[0]?.usesLeft).toBeNull();
    expect(c.abilities[0]?.manaCost).toBe(3);
  });
});

describe("parseWhole y mergeWarnings", () => {
  it("parseWhole acepta enteros, topa en MAX_WHOLE y rechaza lo demás", () => {
    expect(parseWhole("15")).toBe(15);
    expect(parseWhole(" 0 ")).toBe(0);
    expect(parseWhole("1e23")).toBeNull();
    expect(parseWhole("100000000000000000000000")).toBe(MAX_WHOLE);
    expect(parseWhole("")).toBeNull();
    expect(parseWhole("-3")).toBeNull();
    expect(parseWhole("2.5")).toBeNull();
  });

  it("mergeWarnings junta sin repetir", () => {
    expect(mergeWarnings(["a", "b"], ["b", "c"])).toEqual(["a", "b", "c"]);
    expect(mergeWarnings([], [])).toEqual([]);
  });
});
