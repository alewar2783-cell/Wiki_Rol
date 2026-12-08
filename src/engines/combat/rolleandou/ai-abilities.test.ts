import { describe, expect, it } from "vitest";
import { EXAMPLE_ABILITIES } from "../../../lib/combat/examples";
import type { CombatAbility, EffectRoll } from "../ability";
import type { CombatEvent } from "../events";
import { createRng } from "../rng";
import { runFight } from "../system";
import { lobo, lyra, ogro } from "../test-fixtures";
import type { Combatant } from "../types";
import { chooseTurn } from "./ai";
import {
  abilityOptions,
  chooseAction,
  chooseConcentration,
  chooseInterrupter,
  scoreParts,
} from "./ai-abilities";
import { type AttackContext, createContext } from "./attack";
import { rolleandou } from "./fight";

const ofType = <T extends CombatEvent["type"]>(events: CombatEvent[], type: T) =>
  events.filter((e): e is Extract<CombatEvent, { type: T }> => e.type === type);

const example = (name: string): CombatAbility => {
  const found = EXAMPLE_ABILITIES.find((a) => a.name === name);
  if (!found) throw new Error(`falta el ejemplo ${name}`);
  return {
    id: name,
    name,
    manaCost: found.manaCost,
    combat: found.combat,
    usesLeft: null,
    enabled: true,
  };
};
const disparo = example("Disparo certero");
const batido = example("Batido de velocidad");

const ctxOf = (combatants: Combatant[]): AttackContext => {
  const ctx = createContext(combatants, createRng(1));
  ctx.round = 1;
  return ctx;
};

/** Pierna baja la V; Brazo baja el daño cuerpo a cuerpo (lo elige quien ataca). */
const legOrArm: EffectRoll = {
  chance: 100,
  pick: "attacker",
  options: [
    {
      label: "Pierna",
      modifiers: [{ stat: "v", op: "flat", value: "-4", appliesTo: "both", turns: null }],
      damagePerTurn: null,
      then: [],
    },
    {
      label: "Brazo",
      modifiers: [{ stat: "dmg", op: "flat", value: "-4", appliesTo: "both", turns: null }],
      damagePerTurn: null,
      then: [],
    },
  ],
};

const archer: Combatant = {
  ...lyra,
  id: "archer",
  name: "Arquero",
  stats: { ...lyra.stats, v: "1d10", precision: "1d20", dmgD: "4d10" },
  hp: 60,
  hpMax: 60,
  mana: 30,
  manaMax: 30,
  attacks: ["ranged"],
  abilities: [],
};
const foe = (stats: Partial<Combatant["stats"]>): Combatant => ({
  ...ogro,
  stats: { ...ogro.stats, ...stats },
});

describe("scoreParts: la parte elegida", () => {
  it("contra uno veloz que pega flojo apunta a la pierna", () => {
    const target = foe({ v: "1d40", dmg: "1d4" });
    expect(scoreParts(legOrArm, archer, target).choice).toBe(0);
    const scored = scoreParts(legOrArm, archer, target);
    expect(scored.labels).toEqual(["Pierna", "Brazo"]);
    expect(scored.options[0]?.score).toBeGreaterThan(scored.options[1]?.score as number);
  });

  it("contra uno lento que pega fuerte apunta al brazo", () => {
    const target = foe({ v: "1d6", dmg: "1d30" });
    expect(scoreParts(legOrArm, lyra, target).choice).toBe(1);
  });

  it("valora el sangrado esperado y las tiradas encadenadas, con puntajes finitos", () => {
    const bleedRoll: EffectRoll = {
      chance: 100,
      pick: "attacker",
      options: [
        {
          label: "Torso",
          modifiers: [],
          damagePerTurn: "3 + fuerza",
          then: [
            {
              chance: 10,
              pick: "random",
              options: [{ label: "Quebrado", modifiers: [], damagePerTurn: "6", then: [] }],
            },
          ],
        },
        { label: "Nada", modifiers: [], damagePerTurn: null, then: [] },
      ],
    };
    const scored = scoreParts(bleedRoll, archer, foe({}));
    expect(scored.choice).toBe(0);
    expect(scored.options.every((o) => Number.isFinite(o.score) && o.note.startsWith("≈"))).toBe(
      true,
    );
  });

  it("una tirada sin opciones da 0 y no rompe", () => {
    const scored = scoreParts({ chance: 50, pick: "attacker", options: [] }, archer, foe({}));
    expect(scored).toMatchObject({ choice: 0, options: [], labels: [] });
  });
});

describe("abilityOptions", () => {
  it("ofrece Disparo certero contra cada enemigo, en la escala de los ataques", () => {
    const me = { ...archer, abilities: [{ ...disparo }] };
    const ctx = ctxOf([me, ogro, { ...ogro, id: "ogro2", name: "Ogro 2" }]);
    const abilities = abilityOptions(ctx, ctx.combatants[0] as Combatant);
    // Disparo pide concentración: no está lista
    expect(abilities).toEqual([]);
    ctx.concentrating[me.id] = true;
    const ready = abilityOptions(ctx, ctx.combatants[0] as Combatant);
    expect(ready.map((o) => o.option)).toEqual([
      { kind: "ability", abilityId: disparo.id, target: "ogro" },
      { kind: "ability", abilityId: disparo.id, target: "ogro2" },
    ]);
    const basic = chooseTurn(
      ctx.combatants[0] as Combatant,
      { combatants: ctx.combatants, round: 1 },
      createRng(0),
    );
    const basicScore = basic.options.find((o) => o.option.kind === "attack")?.score as number;
    expect((ready[0] as { score: number }).score).toBeGreaterThan(basicScore);
    expect(ready[0]?.note.startsWith("≈")).toBe(true);
  });

  it("no ofrece lo que no puede pagar, lo apagado ni lo que no tiene usos", () => {
    const base = { ...archer, abilities: [{ ...batido }] };
    const options = (mine: Combatant) => {
      const ctx = ctxOf([mine, ogro]);
      return abilityOptions(ctx, ctx.combatants[0] as Combatant);
    };
    expect(options(base).length).toBeGreaterThan(0);
    expect(options({ ...base, mana: 14 })).toEqual([]);
    expect(options({ ...base, abilities: [{ ...batido, enabled: false }] })).toEqual([]);
    expect(options({ ...base, abilities: [{ ...batido, usesLeft: 0 }] })).toEqual([]);
  });

  it("no repite una mejora que ya está activa en el objetivo", () => {
    const me = { ...archer, abilities: [{ ...batido }] };
    const ally = { ...lobo, id: "aliado", name: "Aliado" };
    const ctx = ctxOf([me, ally, ogro]);
    const targets = (c: AttackContext) =>
      abilityOptions(c, c.combatants[0] as Combatant).map((o) =>
        o.option.kind === "ability" ? o.option.target : "",
      );
    expect(targets(ctx).sort()).toEqual(["aliado", "archer"]);
    ctx.effects[me.id] = [
      { key: batido.id, name: batido.name, modifiers: [], damagePerTurn: null, turnsLeft: 2 },
    ];
    expect(targets(ctx)).toEqual(["aliado"]);
    ctx.effects[ally.id] = [
      {
        key: `${batido.id}@2`,
        name: batido.name,
        modifiers: [],
        damagePerTurn: null,
        turnsLeft: 1,
      },
    ];
    expect(targets(ctx)).toEqual([]);
  });

  it("una mejora sin enemigos a la vista no se ofrece", () => {
    const ctx = ctxOf([
      { ...archer, abilities: [{ ...batido }] },
      { ...lobo, side: 0, id: "l2" },
    ]);
    expect(abilityOptions(ctx, ctx.combatants[0] as Combatant)).toEqual([]);
  });

  it("los puntajes son finitos aunque falten variables o la fórmula sea inválida", () => {
    const odd: CombatAbility = {
      ...disparo,
      id: "raro",
      combat: {
        ...(disparo.combat as Extract<CombatAbility["combat"], { type: "attack" }>),
        concentration: null,
        damageMult: "faltante * 2",
        onHit: [
          {
            chance: 100,
            pick: "random",
            options: [
              {
                label: "x",
                modifiers: [
                  { stat: "v", op: "percent", value: "(((", appliesTo: "roll", turns: 2 },
                ],
                damagePerTurn: "otra + 1",
                then: [],
              },
            ],
          },
        ],
      },
    };
    const ctx = ctxOf([{ ...archer, abilities: [odd] }, ogro]);
    const options = abilityOptions(ctx, ctx.combatants[0] as Combatant);
    expect(options).toHaveLength(1);
    expect(Number.isFinite(options[0]?.score)).toBe(true);
  });
});

describe("chooseAction", () => {
  it("sin habilidades es exactamente chooseTurn", () => {
    const ctx = ctxOf([lyra, ogro]);
    const view = { combatants: ctx.combatants, round: 1 };
    expect(chooseAction(ctx, ctx.combatants[0] as Combatant)).toEqual(
      chooseTurn(ctx.combatants[0] as Combatant, view, createRng(1)),
    );
  });

  it("una habilidad lista que rinde más gana al ataque básico", () => {
    const me = { ...archer, abilities: [{ ...disparo }] };
    const ctx = ctxOf([me, ogro]);
    ctx.concentrating[me.id] = true;
    const chosen = chooseAction(ctx, ctx.combatants[0] as Combatant);
    expect(chosen.choice).toMatchObject({ kind: "ability", abilityId: disparo.id });
    expect(chosen.options.length).toBeGreaterThan(1);
  });
});

describe("chooseConcentration", () => {
  const shooter = { ...archer, abilities: [{ ...disparo }] };
  const harmless = foe({ dmg: "1", v: "1d4" });

  it("se concentra cuando la habilidad rinde y el riesgo es chico", () => {
    const ctx = ctxOf([shooter, harmless]);
    const result = chooseConcentration(ctx, ctx.combatants[0] as Combatant);
    expect(result?.ability.id).toBe(disparo.id);
    expect(result?.scored.choice).toBe(true);
    expect(result?.scored.options.map((o) => o.option)).toEqual([false, true]);
  });

  it("el riesgo pesa por la probabilidad de que la concentración salga", () => {
    // El ataque libre solo ocurre si sale (55 %): el riesgo entero (~0,7) superaría la ganancia (~0,5), el ponderado (~0,4) no
    const medium = foe({ dmg: "6", v: "1d4" });
    const ctx = ctxOf([{ ...shooter, hp: 30 }, medium]);
    const result = chooseConcentration(ctx, ctx.combatants[0] as Combatant);
    expect(result?.scored.choice).toBe(true);
    const [, gain, risk] = /gana ~([\d,]+) contra un riesgo de ~([\d,]+)/.exec(
      result?.scored.options[1]?.note ?? "",
    ) as RegExpExecArray;
    const num = (text: string | undefined) => Number((text ?? "").replace(",", "."));
    expect(num(risk) / 0.55).toBeGreaterThan(num(gain));
    expect(num(risk)).toBeLessThan(num(gain));
  });

  it("con una amenaza que lo puede dejar fuera no se concentra", () => {
    const hurt = { ...shooter, hp: 6 };
    const ctx = ctxOf([hurt, ogro]);
    const result = chooseConcentration(ctx, ctx.combatants[0] as Combatant);
    expect(result?.ability.id).toBe(disparo.id);
    expect(result?.scored.choice).toBe(false);
  });

  it("si ya está concentrado, o no tiene habilidades que lo pidan, no hay nada que decidir", () => {
    const ctx = ctxOf([shooter, harmless]);
    ctx.concentrating[shooter.id] = true;
    expect(chooseConcentration(ctx, ctx.combatants[0] as Combatant)).toBeNull();
    const plain = ctxOf([{ ...archer, abilities: [{ ...batido }] }, harmless]);
    expect(chooseConcentration(plain, plain.combatants[0] as Combatant)).toBeNull();
  });

  it("sin nadie que pueda interrumpir no hay riesgo; sin objetivos, no se ofrece", () => {
    const noAttacks = { ...harmless, attacks: [] };
    const ctx = ctxOf([shooter, noAttacks]);
    const result = chooseConcentration(ctx, ctx.combatants[0] as Combatant);
    expect(result?.scored.choice).toBe(true);
    const buffNeedsFocus: CombatAbility = {
      ...batido,
      combat: {
        ...(batido.combat as Extract<CombatAbility["combat"], { type: "buff" }>),
        concentration: { chance: 50 },
      },
    };
    const alone = ctxOf([
      { ...archer, abilities: [buffNeedsFocus] },
      { ...lobo, side: 0, id: "l2" },
    ]);
    expect(chooseConcentration(alone, alone.combatants[0] as Combatant)).toBeNull();
  });
});

describe("chooseInterrupter", () => {
  it("elige al enemigo al que más le conviene pegar; null si ninguno puede", () => {
    const strong = { ...ogro, id: "fuerte", name: "Fuerte" };
    const weak = { ...lobo, id: "debil", name: "Débil", side: 1 };
    const ctx = ctxOf([archer, weak, strong]);
    expect(chooseInterrupter(ctx, ctx.combatants[0] as Combatant)).toBe("fuerte");
    const none = ctxOf([archer, { ...ogro, attacks: [] }]);
    expect(chooseInterrupter(none, none.combatants[0] as Combatant)).toBeNull();
  });
});

describe("peleas con habilidades de ejemplo", () => {
  // Contra un enemigo flojo concentrarse vale la pena; contra el Ogro casi nunca (el golpe libre la corta)
  const hero = {
    ...archer,
    stats: { ...archer.stats, dmgD: "2d10" },
    abilities: [{ ...disparo }, { ...batido }],
  };
  const bandit = foe({ v: "1d6", dmg: "1d4" });

  it("100 semillas terminan sin excepción ni NaN", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const result = runFight(rolleandou, { seed, combatants: [hero, bandit], maxRounds: 40 });
      expect(result.end.type).toBe("end");
      for (const e of ofType(result.events, "think")) {
        expect(e.scored.options.every((o) => Number.isFinite(o.score))).toBe(true);
      }
    }
  }, 120_000);

  it("contra un enemigo flojo la inteligencia sí usa Disparo certero (no lo ignora)", () => {
    let shots = 0;
    let concentrations = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const { events } = runFight(rolleandou, { seed, combatants: [hero, bandit], maxRounds: 40 });
      shots += ofType(events, "ability").filter((e) => e.abilityId === disparo.id).length;
      concentrations += ofType(events, "think").filter((e) => e.topic === "concentrate").length;
    }
    expect(concentrations).toBeGreaterThan(0);
    expect(shots).toBeGreaterThan(0);
  }, 120_000);

  it("al acertar con una habilidad que deja elegir la parte, deja lo que pensó en el registro", () => {
    const attack = disparo.combat as Extract<CombatAbility["combat"], { type: "attack" }>;
    const quick: CombatAbility = {
      ...disparo,
      combat: {
        ...attack,
        concentration: null,
        onHit: attack.onHit.map((r) => ({ ...r, chance: 100 })),
      },
    };
    const events = runFight(rolleandou, {
      seed: 3,
      combatants: [{ ...hero, abilities: [quick] }, bandit],
      maxRounds: 10,
    }).events;
    const part = ofType(events, "think").find((e) => e.topic === "part");
    expect(part?.topic === "part" && part.labels).toEqual(["Pierna", "Brazo", "Torso"]);
    const rolls = ofType(events, "effect-roll").filter((e) => e.byAttacker);
    expect(rolls.length).toBeGreaterThan(0);
  });

  it("contra el Ogro también terminan, sin NaN", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const result = runFight(rolleandou, { seed, combatants: [hero, ogro], maxRounds: 40 });
      for (const e of ofType(result.events, "think")) {
        expect(e.scored.options.every((o) => Number.isFinite(o.score))).toBe(true);
      }
    }
  }, 60_000);

  it("la misma semilla da la misma pelea", () => {
    const run = () =>
      runFight(rolleandou, { seed: 7, combatants: [hero, bandit], maxRounds: 40 }).events;
    expect(run()).toEqual(run());
  });
});
