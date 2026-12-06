import { describe, expect, it } from "vitest";
import type { AbilityCombat, CombatAbility, EffectOption, EffectRoll } from "../ability";
import type { CombatEvent } from "../events";
import { createRng } from "../rng";
import { sequenceRng } from "../test-fixtures";
import type { Combatant } from "../types";
import { targetsOf, usableAbilities, useAbility as castAbility } from "./abilities";
import { type AttackContext, createContext, getCombatant } from "./attack";

// Dados fijos (números sin dado): lo único que se sortea es el crítico y las tiradas de efecto.
function fixed(
  id: string,
  side: number,
  stats: Partial<Combatant["stats"]> = {},
  extra: Partial<Combatant> = {},
): Combatant {
  return {
    id,
    name: id,
    side,
    stats: { v: "10", dmg: "10", f: "", precision: "", dmgD: "", dmgM: "", ...stats },
    vars: {},
    hp: 100,
    hpMax: 100,
    mana: 20,
    manaMax: 20,
    attacks: ["melee"],
    abilities: [],
    personality: "balanced",
    farOrReady: false,
    canSurrender: false,
    ...extra,
  };
}

const opt = (label: string, over: Partial<EffectOption> = {}): EffectOption => ({
  label,
  modifiers: [],
  damagePerTurn: null,
  then: [],
  ...over,
});
const roll = (options: EffectOption[], over: Partial<EffectRoll> = {}): EffectRoll => ({
  chance: 100,
  pick: "random",
  options,
  ...over,
});
const attackCombat = (over: Partial<Extract<AbilityCombat, { type: "attack" }>> = {}) =>
  ({
    type: "attack",
    target: "enemy",
    attack: "melee",
    damageMult: "1",
    critBonus: 0,
    concentration: null,
    onHit: [],
    ...over,
  }) as AbilityCombat;
const ability = (combat: AbilityCombat, over: Partial<CombatAbility> = {}): CombatAbility => ({
  id: "hab",
  name: "Golpe",
  manaCost: 15,
  usesLeft: null,
  enabled: true,
  combat,
  ...over,
});
const slow = { v: "1" }; // Reacción 2: cualquier ataque con V 10 pega sin defensa
const debuff = (value: string) => ({
  stat: "v" as const,
  op: "flat" as const,
  value,
  appliesTo: "both" as const,
  turns: null,
});

const NO_CRIT = 0.5;
function setup(
  ab: CombatAbility,
  opts: {
    rng?: number[];
    user?: Partial<Combatant>;
    target?: Partial<Combatant>;
    more?: Combatant[];
  } = {},
) {
  const user = fixed("a", 0, {}, { abilities: [ab], ...opts.user });
  const target = fixed("b", 1, slow, opts.target);
  const ctx = createContext(
    [user, target, ...(opts.more ?? [])],
    sequenceRng(opts.rng ?? [NO_CRIT]),
  );
  ctx.round = 1;
  return { ctx, user: getCombatant(ctx, "a"), target: getCombatant(ctx, "b"), original: user };
}
const ofType = <T extends CombatEvent["type"]>(ctx: AttackContext, type: T) =>
  ctx.events.filter((e): e is Extract<CombatEvent, { type: T }> => e.type === type);
const pick0 = () => 0;

describe("usableAbilities", () => {
  it("pide maná, usos, estar prendida y las stats de su ataque", () => {
    const base = attackCombat();
    const { ctx, user } = setup(ability(base));
    expect(usableAbilities(ctx, user)).toHaveLength(1);

    const cases: [string, CombatAbility, Partial<Combatant>][] = [
      ["sin maná", ability(base), { mana: 14 }],
      ["sin usos", ability(base, { usesLeft: 0 }), {}],
      ["apagada", ability(base, { enabled: false }), {}],
      [
        "sin la stat de daño",
        ability(attackCombat({ attack: "ranged" })),
        { stats: { v: "10", dmg: "", f: "", precision: "10", dmgD: "", dmgM: "" } },
      ],
      [
        "sin la stat de velocidad",
        ability(attackCombat({ attack: "ranged" })),
        { stats: { v: "10", dmg: "", f: "", precision: "", dmgD: "10", dmgM: "" } },
      ],
    ];
    for (const [label, ab, extra] of cases) {
      const s = setup(ab, { user: extra });
      expect(usableAbilities(s.ctx, s.user), label).toEqual([]);
    }
  });

  it("con usos que quedan y maná justo sí se puede usar; el ajuste de maná 0 también", () => {
    const s = setup(ability(attackCombat(), { usesLeft: 1 }), { user: { mana: 15 } });
    expect(usableAbilities(s.ctx, s.user)).toHaveLength(1);
  });

  it("sin a quién apuntar no es opción (ataque sin enemigos, mejora a un aliado sin aliados no: uno mismo cuenta)", () => {
    const s = setup(ability(attackCombat()));
    s.ctx.status.b = "down";
    expect(usableAbilities(s.ctx, s.user)).toEqual([]);
    const buff = setup(
      ability({ type: "buff", target: "ally", concentration: null, modifiers: [debuff("1")] }),
    );
    buff.ctx.status.b = "down";
    expect(usableAbilities(buff.ctx, buff.user)).toHaveLength(1);
  });
});

describe("useAbility: costo y ataque", () => {
  it("descuenta maná (20 → 5) y usos de la copia, nunca del original, y lo deja en un evento", () => {
    const s = setup(ability(attackCombat(), { usesLeft: 3 }));
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", pick0);
    expect(s.user.mana).toBe(5);
    expect(s.user.abilities[0]?.usesLeft).toBe(2);
    expect(s.original.mana).toBe(20);
    expect(s.original.abilities[0]?.usesLeft).toBe(3);
    expect(ofType(s.ctx, "ability")[0]).toEqual({
      type: "ability",
      round: 1,
      who: "a",
      abilityId: "hab",
      name: "Golpe",
      target: "b",
      manaCost: 15,
      manaBefore: 20,
      manaAfter: 5,
      usesLeft: 2,
    });
  });

  it("daño 10 × 1,5 = 15, y el evento de ataque lleva la habilidad", () => {
    const s = setup(ability(attackCombat({ damageMult: "1.5" })));
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", pick0);
    const attack = ofType(s.ctx, "attack")[0];
    expect(attack).toMatchObject({ power: 15, crit: false, ability: "Golpe", source: "turn" });
    expect(ofType(s.ctx, "damage")[0]).toMatchObject({ amount: 15, cause: "unguarded" });
    expect(s.target.hp).toBe(85);
  });

  it("el crítico duplica y su probabilidad es 1 % + el bono", () => {
    const hit = setup(ability(attackCombat({ damageMult: "1.5", critBonus: 15 })), {
      rng: [0.159],
    });
    castAbility(hit.ctx, hit.user, hit.user.abilities[0] as CombatAbility, "b", pick0);
    expect(ofType(hit.ctx, "attack")[0]).toMatchObject({ crit: true, power: 30 });

    const miss = setup(ability(attackCombat({ critBonus: 15 })), { rng: [0.16] });
    castAbility(miss.ctx, miss.user, miss.user.abilities[0] as CombatAbility, "b", pick0);
    expect(ofType(miss.ctx, "attack")[0]).toMatchObject({ crit: false, power: 10 });
  });

  it("redondea una sola vez, al dañar: 10 × 0,25 = 2,5 → 3", () => {
    const s = setup(ability(attackCombat({ damageMult: "0.25" })));
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", pick0);
    expect(ofType(s.ctx, "attack")[0]?.power).toBe(2.5);
    expect(ofType(s.ctx, "damage")[0]?.amount).toBe(3);
  });

  it("una variable ausente en la fórmula vale 0: sin NaN y sin daño", () => {
    const s = setup(ability(attackCombat({ damageMult: "@nada * 2", onHit: [roll([opt("X")])] })));
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", pick0);
    expect(ofType(s.ctx, "attack")[0]?.power).toBe(0);
    expect(ofType(s.ctx, "damage")).toEqual([]);
    expect(s.target.hp).toBe(100);
    expect(JSON.stringify(s.ctx.events)).not.toContain('null,"power"');
    expect(Number.isNaN(s.target.hp)).toBe(false);
  });

  it("una variable presente multiplica: @fuerza = 2 → daño 20", () => {
    const s = setup(ability(attackCombat({ damageMult: "@fuerza" })), {
      user: { vars: { fuerza: 2 } },
    });
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", pick0);
    expect(s.target.hp).toBe(80);
  });
});

describe("useAbility: efectos al acertar", () => {
  const withEffects = (over: Partial<Extract<AbilityCombat, { type: "attack" }>> = {}) =>
    ability(
      attackCombat({ onHit: [roll([opt("Pierna", { modifiers: [debuff("-4")] })])], ...over }),
    );

  it("sin defensa: el golpe da y el efecto queda", () => {
    const s = setup(withEffects());
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", pick0);
    expect(s.ctx.effects.b?.[0]).toMatchObject({ key: "hab/0.0", name: "Pierna" });
    expect(ofType(s.ctx, "effect-roll")[0]).toMatchObject({
      target: "b",
      name: "Golpe",
      chance: 100,
      success: true,
      picked: "Pierna",
      byAttacker: false,
    });
    expect(s.target.mods?.v?.bothFlat).toBe(-4);
  });

  it("bloqueo total: sin daño pero con los efectos", () => {
    // Reacción superada con «Lejos o preparado»: solo puede Bloquear, y su daño supera al ataque
    const s = setup(withEffects(), {
      target: {
        farOrReady: true,
        stats: { v: "1", dmg: "50", f: "", precision: "", dmgD: "", dmgM: "" },
      },
    });
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", pick0);
    expect(ofType(s.ctx, "defense")[0]).toMatchObject({ defense: "block", result: "blocked" });
    expect(s.target.hp).toBe(100);
    expect(s.ctx.effects.b).toHaveLength(1);
  });

  it("esquiva ganada: no hay efectos", () => {
    const s = setup(withEffects(), {
      user: { stats: { v: "1", dmg: "10", f: "", precision: "", dmgD: "", dmgM: "" } },
      target: { stats: { v: "100", dmg: "0", f: "", precision: "", dmgD: "", dmgM: "" } },
    });
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", pick0);
    expect(ofType(s.ctx, "defense")[0]).toMatchObject({ defense: "dodge", result: "avoided" });
    expect(s.ctx.effects.b).toBeUndefined();
    expect(ofType(s.ctx, "effect-roll")).toEqual([]);
  });

  it("el que cae con ese mismo golpe no recibe efectos", () => {
    const s = setup(withEffects(), { target: { hp: 5 } });
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", pick0);
    expect(s.ctx.status.b).toBe("down");
    expect(s.ctx.effects.b).toBeUndefined();
    expect(ofType(s.ctx, "effect-roll")).toEqual([]);
  });

  it("quien se interpone recibe el golpe y los efectos", () => {
    const guard = fixed("g", 1, { v: "100" }, { hp: 200, hpMax: 200 });
    const s = setup(withEffects({ damageMult: "3" }), {
      target: { hp: 10, hpMax: 10 },
      more: [guard],
    });
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", pick0);
    const interpose = ofType(s.ctx, "interpose")[0];
    expect(interpose).toMatchObject({ interposer: "g", target: "b", reached: true });
    expect(s.ctx.effects.g).toHaveLength(1);
    expect(s.ctx.effects.b).toBeUndefined();
  });
});

describe("useAbility: tiradas de efecto", () => {
  const parts = ["Pierna", "Brazo", "Torso"].map((l) => opt(l, { modifiers: [debuff("-1")] }));

  it("la opción elegida por el atacante sale de choosePart", () => {
    const attackerRoll = roll(parts, { pick: "attacker" });
    const s = setup(ability(attackCombat({ onHit: [attackerRoll] })));
    const calls: unknown[][] = [];
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", (...args) => {
      calls.push(args);
      return 2;
    });
    expect(ofType(s.ctx, "effect-roll")[0]).toMatchObject({ picked: "Torso", byAttacker: true });
    expect(s.ctx.effects.b?.[0]?.key).toBe("hab/0.2");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[0]).toEqual(attackerRoll);
    expect((calls[0]?.[1] as Combatant).id).toBe("a");
    expect((calls[0]?.[2] as Combatant).id).toBe("b");
  });

  it("al azar usa una tirada y con una sola opción no gasta azar ni llama a choosePart", () => {
    // 3 opciones: chance 0,5 → 0,99 → opción 2
    const many = setup(ability(attackCombat({ onHit: [roll(parts)] })), {
      rng: [NO_CRIT, 0.1, 0.99],
    });
    castAbility(many.ctx, many.user, many.user.abilities[0] as CombatAbility, "b", pick0);
    expect(ofType(many.ctx, "effect-roll")[0]).toMatchObject({ picked: "Torso" });

    let called = false;
    const one = setup(
      ability(attackCombat({ onHit: [roll([opt("Sola")], { pick: "attacker" })] })),
    );
    castAbility(one.ctx, one.user, one.user.abilities[0] as CombatAbility, "b", () => {
      called = true;
      return 0;
    });
    expect(called).toBe(false);
    expect(ofType(one.ctx, "effect-roll")[0]).toMatchObject({ picked: "Sola", byAttacker: false });
  });

  it("un índice fuera de rango se acota", () => {
    const s = setup(ability(attackCombat({ onHit: [roll(parts, { pick: "attacker" })] })));
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", () => 99);
    expect(ofType(s.ctx, "effect-roll")[0]?.picked).toBe("Torso");
    const low = setup(ability(attackCombat({ onHit: [roll(parts, { pick: "attacker" })] })));
    castAbility(low.ctx, low.user, low.user.abilities[0] as CombatAbility, "b", () => -3);
    expect(ofType(low.ctx, "effect-roll")[0]?.picked).toBe("Pierna");
  });

  it("si la probabilidad falla no hay opción ni efecto", () => {
    const s = setup(ability(attackCombat({ onHit: [roll(parts, { chance: 10 })] })), {
      rng: [NO_CRIT, 0.5],
    });
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", pick0);
    expect(ofType(s.ctx, "effect-roll")[0]).toMatchObject({ success: false, picked: null });
    expect(s.ctx.effects.b).toBeUndefined();
  });

  it("el quebrado solo sale si hubo debuff", () => {
    const quebrado = roll([opt("Quebrado", { modifiers: [debuff("-5")] })], { chance: 100 });
    const leg = opt("Pierna", { modifiers: [debuff("-4")], then: [quebrado] });
    const hit = setup(ability(attackCombat({ onHit: [roll([leg], { chance: 100 })] })));
    castAbility(hit.ctx, hit.user, hit.user.abilities[0] as CombatAbility, "b", pick0);
    expect(hit.ctx.effects.b?.map((e) => [e.key, e.name])).toEqual([
      ["hab/0.0", "Pierna"],
      ["hab/0.0/0.0", "Quebrado"],
    ]);
    expect(hit.target.mods?.v?.bothFlat).toBe(-9);

    const none = setup(ability(attackCombat({ onHit: [roll([leg], { chance: 10 })] })), {
      rng: [NO_CRIT, 0.5],
    });
    castAbility(none.ctx, none.user, none.user.abilities[0] as CombatAbility, "b", pick0);
    expect(ofType(none.ctx, "effect-roll")).toHaveLength(1);
    expect(none.ctx.effects.b).toBeUndefined();
  });

  it("el sangrado se calcula con las variables de quien ataca", () => {
    const bleed = opt("Torso", { damagePerTurn: "@fuerza + @nada" });
    const s = setup(ability(attackCombat({ onHit: [roll([bleed])] })), {
      user: { vars: { fuerza: 3 } },
    });
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "b", pick0);
    expect(s.ctx.effects.b?.[0]?.damagePerTurn).toBe("3");
  });
});

describe("useAbility: mejoras", () => {
  const buff = (target: "self" | "ally"): CombatAbility =>
    ability(
      { type: "buff", target, concentration: null, modifiers: [debuff("5")] },
      { name: "Batido" },
    );

  it("se aplica a quien se apunta (uno mismo o un aliado) y cobra el maná", () => {
    const ally = fixed("c", 0);
    const s = setup(buff("ally"), { more: [ally] });
    castAbility(s.ctx, s.user, s.user.abilities[0] as CombatAbility, "c", pick0);
    expect(getCombatant(s.ctx, "c").mods?.v?.bothFlat).toBe(5);
    expect(s.ctx.effects.c?.[0]).toMatchObject({ key: "hab", name: "Batido" });
    expect(s.user.mana).toBe(5);
    expect(ofType(s.ctx, "attack")).toEqual([]);
  });

  it("sobre uno mismo, y volver a usarla renueva en vez de apilar", () => {
    const s = setup(buff("self"), { user: { mana: 40 } });
    const ab = s.user.abilities[0] as CombatAbility;
    castAbility(s.ctx, s.user, ab, "a", pick0);
    castAbility(s.ctx, s.user, ab, "a", pick0);
    expect(s.user.mods?.v?.bothFlat).toBe(5);
    expect(ofType(s.ctx, "effect-start").map((e) => e.renewed)).toEqual([false, true]);
  });

  it("«self» solo apunta a uno mismo y «ally» incluye a los aliados", () => {
    const ally = fixed("c", 0);
    const self = setup(buff("self"), { more: [ally] });
    expect(targetsOf(self.ctx, self.user, buff("self")).map((c) => c.id)).toEqual(["a"]);
    expect(targetsOf(self.ctx, self.user, buff("ally")).map((c) => c.id)).toEqual(["a", "c"]);
    expect(targetsOf(self.ctx, self.user, ability(attackCombat())).map((c) => c.id)).toEqual(["b"]);
  });
});

describe("useAbility: los efectos según la defensa (muchas semillas)", () => {
  it("los efectos entran una vez cuando se lleva el golpe y no cuando se esquiva, se evita o rebota", () => {
    const hurt = ability(
      attackCombat({ onHit: [roll([opt("Marca", { modifiers: [debuff("-1")] })])] }),
    );
    const seen = new Set<string>();
    const profiles = [
      { v: "1d20", dmg: "1d10" },
      { v: "1d40", dmg: "1d2" },
      { v: "1d6", dmg: "3d10" },
      { v: "1d20", dmg: "1d20" },
      { v: "1d12", dmg: "5d10" },
      { v: "1d25", dmg: "4d10" },
      { v: "1d30", dmg: "1d12" },
    ];
    for (let seed = 1; seed <= 140; seed++) {
      const profile = profiles[seed % profiles.length] as { v: string; dmg: string };
      const dice = { v: "1d20", dmg: "1d10", f: "", precision: "", dmgD: "", dmgM: "" };
      const defender = { ...dice, ...profile };
      const user = fixed("a", 0, dice, { abilities: [hurt] });
      const target = fixed("b", 1, defender, { hp: 1000, hpMax: 1000 });
      const ctx = createContext([user, target], createRng(seed));
      ctx.round = 1;
      castAbility(ctx, getCombatant(ctx, "a"), hurt, "b", pick0);

      const defense = ofType(ctx, "defense").find((d) => d.attacker === "a" && d.defender === "b");
      let lands = true;
      let label = "sin defensa";
      if (defense) {
        label = `${defense.defense}:${defense.result}:${defense.partialTo ?? ""}`;
        if (defense.result === "avoided") lands = false;
        if (defense.result === "partial" && defense.partialTo === "attacker") lands = false;
      }
      seen.add(label);
      const rolls = ofType(ctx, "effect-roll").filter((e) => e.target === "b");
      expect(rolls.length, `semilla ${seed}: ${label}`).toBe(lands ? 1 : 0);
    }
    // Se recorrieron de verdad esas ramas: sin defensa, esquivar (ganada, perdida, empate) y contraatacar
    for (const label of [
      "sin defensa",
      "dodge:avoided:",
      "dodge:hit:",
      "dodge:tie:",
      "counter:counter:",
    ])
      expect(seen.has(label), label).toBe(true);
  }, 20_000);
});
