import { describe, expect, it } from "vitest";
import type { CombatEvent } from "../events";
import { sequenceRng } from "../test-fixtures";
import type { BasicAttackKind, Combatant, Defense } from "../types";
import {
  type AttackContext,
  createContext,
  MAX_LOOP_ROUNDS,
  MAX_REACTION_DEPTH,
  performAttack,
} from "./attack";

/** Un combatiente de dados fijos (números sin dado): sus tiradas son siempre las mismas. */
function fixed(
  id: string,
  side: number,
  stats: Partial<Combatant["stats"]>,
  extra: Partial<Combatant> = {},
): Combatant {
  return {
    id,
    name: id,
    side,
    stats: { v: "10", dmg: "6", f: "", precision: "", dmgD: "", dmgM: "", ...stats },
    vars: {},
    hp: 100,
    hpMax: 100,
    mana: 0,
    manaMax: 0,
    attacks: ["melee"],
    abilities: [],
    personality: "balanced",
    farOrReady: false,
    canSurrender: false,
    ...extra,
  };
}

// 0,5 nunca es crítico (el crítico es 1 %); 0,001 siempre lo es.
const NO_CRIT = 0.5;

function run(
  combatants: Combatant[],
  opts: { allowed?: Defense[]; depth?: number; kind?: BasicAttackKind; rng?: number[] } = {},
): { events: CombatEvent[]; ctx: AttackContext } {
  const ctx = createContext(combatants, sequenceRng(opts.rng ?? [NO_CRIT]));
  ctx.round = 1;
  performAttack(ctx, "a", "b", opts.kind ?? "melee", { allowed: opts.allowed, depth: opts.depth });
  return { events: ctx.events, ctx };
}

const ofType = <T extends CombatEvent["type"]>(events: CombatEvent[], type: T) =>
  events.filter((e): e is Extract<CombatEvent, { type: T }> => e.type === type);

const a = (stats: Partial<Combatant["stats"]> = {}, extra: Partial<Combatant> = {}) =>
  fixed("a", 0, stats, extra);
const b = (stats: Partial<Combatant["stats"]> = {}, extra: Partial<Combatant> = {}) =>
  fixed("b", 1, stats, extra);

describe("el ataque y la Reacción", () => {
  it("deja las tiradas del ataque y copia a los combatientes", () => {
    const def = b({ v: "20" });
    const { events, ctx } = run([a(), def], { allowed: ["block"] });
    const attack = ofType(events, "attack")[0];
    expect(attack).toMatchObject({
      attacker: "a",
      target: "b",
      kind: "melee",
      source: "turn",
      depth: 0,
    });
    expect(attack?.speed.total).toBe(10);
    expect(attack?.damage.total).toBe(6);
    expect(attack?.crit).toBe(false);
    expect(ctx.combatants[1]).not.toBe(def);
    expect(def.hp).toBe(100);
  });

  it("un crítico duplica el daño antes de la defensa", () => {
    const { events } = run([a(), b({ v: "1" })], { rng: [0.001] });
    expect(ofType(events, "attack")[0]).toMatchObject({ crit: true, power: 12 });
    expect(ofType(events, "damage")[0]?.amount).toBe(12);
  });

  it("si la velocidad supera la Reacción, pega sin defensa y no hay evento de defensa", () => {
    // V del defensor 3 → Reacción 6; el ataque va a 10
    const { events } = run([a(), b({ v: "3" })]);
    expect(ofType(events, "reaction-exceeded")[0]).toMatchObject({
      attackSpeed: 10,
      reaction: 6,
      farOrReady: false,
    });
    expect(ofType(events, "defense")).toHaveLength(0);
    expect(ofType(events, "damage")[0]).toMatchObject({
      amount: 6,
      cause: "unguarded",
      hpBefore: 100,
      hpAfter: 94,
    });
  });

  it("igualar la Reacción no la supera", () => {
    const { events } = run([a(), b({ v: "5" })], { allowed: ["block"] });
    expect(ofType(events, "reaction-exceeded")).toHaveLength(0);
    expect(ofType(events, "defense")).toHaveLength(1);
  });

  it("con «Lejos o preparado» solo puede Bloquear", () => {
    const { events } = run([a(), b({ v: "3" }, { farOrReady: true })]);
    expect(ofType(events, "reaction-exceeded")[0]?.farOrReady).toBe(true);
    const defenses = ofType(events, "defense");
    expect(defenses).toHaveLength(1);
    expect(defenses[0]?.defense).toBe("block");
  });

  it("a profundidad máxima el ataque entra sin defensa", () => {
    const { events } = run([a(), b({ v: "20" })], { depth: MAX_REACTION_DEPTH });
    expect(ofType(events, "defense")).toHaveLength(0);
    expect(ofType(events, "damage")[0]?.cause).toBe("unguarded");
  });

  it("el HP no baja de 0 y quien cae queda fuera de combate", () => {
    const { events, ctx } = run([a({ dmg: "50" }), b({ v: "3" }, { hp: 20 })]);
    expect(ofType(events, "damage")[0]).toMatchObject({ amount: 50, hpBefore: 20, hpAfter: 0 });
    expect(ofType(events, "down")[0]?.combatant).toBe("b");
    expect(ctx.status.b).toBe("down");
  });
});

describe("interponerse", () => {
  const ally = () => fixed("c", 1, { v: "20", dmg: "40" });

  it("quien llega recibe el ataque en su lugar y no puede Esquivar", () => {
    const frail = b({ v: "1" }, { hp: 3, hpMax: 100 });
    const { events } = run([a({ dmg: "30" }), frail, ally()], { rng: [NO_CRIT, 0.99] });
    const interpose = ofType(events, "interpose")[0];
    expect(interpose).toMatchObject({ interposer: "c", target: "b", reached: true });
    expect(ofType(events, "reaction-exceeded")).toHaveLength(0);
    const defense = ofType(events, "defense")[0];
    expect(defense?.defender).toBe("c");
    expect(defense?.defense).not.toBe("dodge");
    expect(ofType(events, "damage").every((d) => d.target !== "b")).toBe(true);
  });

  it("si no llega, el ataque sigue contra el objetivo", () => {
    const slow = fixed("c", 1, { v: "1d20", dmg: "40" });
    const frail = b({ v: "1" }, { hp: 3, hpMax: 100 });
    const { events } = run([a({ dmg: "30" }), frail, slow], { rng: [NO_CRIT, 0] });
    expect(ofType(events, "interpose")[0]).toMatchObject({ reached: false });
    expect(ofType(events, "reaction-exceeded")[0]?.target).toBe("b");
  });

  it("no hay interposición contra los ataques que ya son reacciones", () => {
    const { events } = run([a(), b(), ally()], { depth: 1, allowed: ["block"] });
    expect(ofType(events, "interpose")).toHaveLength(0);
  });
});

describe("Esquivar", () => {
  it("V mayor evita el ataque", () => {
    const { events } = run([a(), b({ v: "20" })], { allowed: ["dodge"] });
    expect(ofType(events, "defense")[0]).toMatchObject({ defense: "dodge", result: "avoided" });
    expect(ofType(events, "damage")).toHaveLength(0);
  });

  it("V menor recibe el daño completo", () => {
    const { events } = run([a(), b({ v: "5" })], { allowed: ["dodge"] });
    expect(ofType(events, "defense")[0]?.result).toBe("hit");
    expect(ofType(events, "damage")[0]).toMatchObject({ amount: 6, cause: "hit" });
  });

  it("empate con un ataque improvisado más rápido: el atacante puede defenderse", () => {
    const att = a({ v: "40", precision: "10", dmgD: "2" }, { attacks: ["ranged"] });
    const def = b(
      { v: "10", dmg: "2", precision: "30", dmgD: "10" },
      { attacks: ["melee", "ranged"] },
    );
    const { events } = run([att, def], { allowed: ["dodge"], kind: "ranged" });
    expect(ofType(events, "defense")[0]?.result).toBe("tie");
    expect(ofType(events, "tie-response")[0]).toMatchObject({ response: "improvised", tieV: 10 });
    const improvised = ofType(events, "attack").find((e) => e.source === "improvised");
    expect(improvised).toMatchObject({ attacker: "b", target: "a", kind: "ranged", depth: 1 });
    expect(events.some((e) => e.type === "think" && e.who === "a" && e.topic === "defense")).toBe(
      true,
    );
    expect(ofType(events, "damage")[0]).toMatchObject({ target: "b", cause: "tie" });
  });

  it("empate con un improvisado que no es más rápido: entra sin defensa", () => {
    const { events } = run([a({ v: "10", dmg: "2" }), b({ v: "10", dmg: "10" })], {
      allowed: ["dodge"],
    });
    expect(ofType(events, "tie-response")[0]?.response).toBe("improvised");
    expect(ofType(events, "damage").map((d) => [d.target, d.cause])).toEqual([
      ["b", "tie"],
      ["a", "unguarded"],
    ]);
  });

  it("quien cae con el golpe no hace el improvisado", () => {
    const { events } = run([a({ dmg: "10" }), b({ v: "10", dmg: "100" }, { hp: 10 })], {
      allowed: ["dodge"],
    });
    expect(ofType(events, "tie-response")[0]?.response).toBe("improvised");
    expect(ofType(events, "attack").filter((e) => e.source === "improvised")).toHaveLength(0);
  });

  it("empate sin ataque propio: bloqueo débil con la mitad de su daño", () => {
    const def = b({ v: "10", f: "30" }, { attacks: ["magic"] });
    const { events } = run([a({ dmg: "5" }), def], { allowed: ["dodge"] });
    expect(ofType(events, "tie-response")[0]).toMatchObject({
      response: "weakBlock",
      dDef: { total: 30 },
      damage: 0,
    });
    expect(ofType(events, "damage")).toHaveLength(0);
  });
});

describe("Bloquear", () => {
  const block = (dDef: string) => run([a({ dmg: "20" }), b({ dmg: dDef })], { allowed: ["block"] });

  it("DJ mayor: no entra daño", () => {
    const { events } = block("30");
    expect(ofType(events, "defense")[0]).toMatchObject({ defense: "block", result: "blocked" });
    expect(ofType(events, "damage")).toHaveLength(0);
  });

  it("DJ menor: el 85 % de la diferencia (8,5 sube a 9)", () => {
    const { events } = block("10");
    expect(ofType(events, "defense")[0]?.result).toBe("reduced");
    expect(ofType(events, "damage")[0]).toMatchObject({ amount: 9, cause: "block" });
  });

  it("empate: el 15 % del daño del atacante", () => {
    const { events } = block("20");
    expect(ofType(events, "defense")[0]?.result).toBe("tie");
    expect(ofType(events, "damage")[0]?.amount).toBe(3);
  });
});

describe("Desviar", () => {
  const deflectWith = (
    def: Partial<Combatant["stats"]>,
    att: Partial<Combatant["stats"]> = {},
    extra: Partial<Combatant> = {},
  ) => run([a(att), b(def, extra)], { allowed: ["deflect"] });

  it("pierde en V y en daño: recibe el ataque y queda desprotegido (solo Bloquear o Contraatacar)", () => {
    const { events } = deflectWith({ v: "5", dmg: "1" });
    expect(ofType(events, "defense")[0]?.result).toBe("exposed");
    expect(ofType(events, "exposed")).toHaveLength(1);
    const extra = ofType(events, "attack").filter((e) => e.source === "extra");
    expect(extra).toHaveLength(1);
    expect(extra[0]).toMatchObject({ attacker: "a", target: "b", depth: 1 });
    const thoughts = ofType(events, "think").filter((e) => e.topic === "defense");
    expect(thoughts).toHaveLength(2);
    const last = thoughts[1];
    expect(["block", "counter"]).toContain(last?.topic === "defense" ? last.scored.choice : "");
    expect(last?.topic === "defense" && last.scored.options.map((o) => o.option).sort()).toEqual([
      "block",
      "counter",
    ]);
  });

  it("si cae con el primer golpe, no hay ataque extra", () => {
    const { events } = deflectWith({ v: "5", dmg: "1" }, { dmg: "200" });
    expect(ofType(events, "exposed")).toHaveLength(1);
    expect(ofType(events, "attack")).toHaveLength(1);
  });

  it("gana en las dos: evita el ataque y contraataca gratis", () => {
    const { events } = deflectWith({ v: "20", dmg: "10" });
    expect(ofType(events, "defense")[0]?.result).toBe("avoided");
    expect(ofType(events, "counter")[0]).toMatchObject({ who: "b", target: "a", free: true });
    const free = ofType(events, "attack").find((e) => e.source === "free-counter");
    expect(free).toMatchObject({ attacker: "b", target: "a", depth: 1 });
  });

  it("gana en las dos pero sin ataque propio: solo evita", () => {
    const { events } = deflectWith({ v: "20", f: "10" }, {}, { attacks: ["magic"] });
    expect(ofType(events, "counter")).toHaveLength(0);
    expect(ofType(events, "damage")).toHaveLength(0);
  });

  it("pierde V y empata daño: recibe una parte y queda Empujado", () => {
    const { events } = deflectWith({ v: "5", dmg: "6" });
    expect(ofType(events, "defense")[0]?.result).toBe("partial");
    expect(ofType(events, "pushed")[0]).toMatchObject({ target: "b", by: "a" });
    expect(ofType(events, "defense")[0]).toMatchObject({ partialTo: "defender", partialStat: "v" });
    expect(ofType(events, "damage")[0]).toMatchObject({ target: "b", amount: 3, cause: "deflect" });
  });

  it("gana V y empata daño: la parte la recibe el atacante, que queda Empujado", () => {
    const { events } = deflectWith({ v: "20", dmg: "6" });
    expect(ofType(events, "pushed")[0]).toMatchObject({ target: "a", by: "b" });
    expect(ofType(events, "defense")[0]).toMatchObject({ partialTo: "attacker", partialStat: "v" });
    expect(ofType(events, "damage")[0]).toMatchObject({ target: "a", from: "b", amount: 3 });
  });

  it("empata V y pierde daño: parte por daño, sin Empujado", () => {
    const { events } = deflectWith({ v: "10", dmg: "3" });
    expect(ofType(events, "pushed")).toHaveLength(0);
    expect(ofType(events, "defense")[0]).toMatchObject({ partialTo: "defender", partialStat: "d" });
    expect(ofType(events, "damage")[0]).toMatchObject({ target: "b", amount: 3 });
  });

  it("Empujado se anota aunque la parte sea 0", () => {
    const { events } = deflectWith({ v: "5", dmg: "0" }, { dmg: "0" });
    expect(ofType(events, "defense")[0]?.result).toBe("partial");
    expect(ofType(events, "pushed")[0]).toMatchObject({ target: "b" });
    expect(ofType(events, "damage")).toHaveLength(0);
  });

  it("si en el loop caen los dos, no se resuelve nada después", () => {
    const att = a({ dmg: "50" }, { hp: 50, hpMax: 50 });
    const def = b({ v: "10", dmg: "50" }, { hp: 50, hpMax: 50 });
    const { events } = run([att, def], { allowed: ["deflect"] });
    expect(events.slice(-4).map((e) => e.type)).toEqual(["damage", "down", "damage", "down"]);
  });

  it("empata las dos: loop de golpes mutuos con tope de 20 vueltas", () => {
    const att = a({ dmg: "1" }, { hp: 1000, hpMax: 1000 });
    const def = b({ v: "10", dmg: "1" }, { hp: 1000, hpMax: 1000 });
    const { events } = run([att, def], { allowed: ["deflect"] });
    const loops = ofType(events, "loop-round");
    expect(loops).toHaveLength(MAX_LOOP_ROUNDS);
    expect(loops[0]).toMatchObject({ n: 1, attackerPower: 1, defenderPower: 1 });
    expect(ofType(events, "damage")).toHaveLength(2 * MAX_LOOP_ROUNDS);
  });

  it("el loop termina cuando alguien cae", () => {
    const att = a({ dmg: "5" }, { hp: 10, hpMax: 10 });
    const def = b({ v: "10", dmg: "5" }, { hp: 1000, hpMax: 1000 });
    const { events, ctx } = run([att, def], { allowed: ["deflect"] });
    expect(ofType(events, "loop-round")).toHaveLength(2);
    expect(ctx.status.a).toBe("down");
  });

  it("el loop termina si alguno no quiere seguir", () => {
    const att = a({ dmg: "5" }, { hp: 3, hpMax: 100 });
    const def = b({ v: "10", dmg: "5" });
    const { events } = run([att, def], { allowed: ["deflect"] });
    expect(ofType(events, "defense")[0]?.result).toBe("loop");
    expect(ofType(events, "loop-round")).toHaveLength(0);
  });

  it("un crítico en el loop duplica el daño de esa vuelta", () => {
    const { events } = run([a({ dmg: "5" }), b({ v: "10", dmg: "5" })], {
      allowed: ["deflect"],
      rng: [NO_CRIT, 0.001, NO_CRIT],
    });
    expect(ofType(events, "loop-round")[0]).toMatchObject({
      attackerCrit: true,
      attackerPower: 10,
      defenderCrit: false,
    });
  });
});

describe("Contraatacar", () => {
  it("sin ser 1,7 veces más rápido: entra el ataque y después contraataca", () => {
    const { events } = run([a(), b({ v: "15" })], { allowed: ["counter"] });
    expect(ofType(events, "counter")[0]).toMatchObject({
      first: false,
      free: false,
      vCounter: 15,
      vAttack: 10,
    });
    expect(ofType(events, "damage")[0]?.target).toBe("b");
    expect(ofType(events, "attack").find((e) => e.source === "counter")).toMatchObject({
      attacker: "b",
      depth: 1,
    });
  });

  it("si el defensor cae con el golpe, no contraataca", () => {
    const { events } = run([a({ dmg: "50" }), b({ v: "15" }, { hp: 5 })], { allowed: ["counter"] });
    expect(ofType(events, "attack").filter((e) => e.source === "counter")).toHaveLength(0);
    expect(ofType(events, "counter")).toHaveLength(0);
    // La decisiva es la última cosa que pasa: nada se resuelve después
    expect(events.at(-1)?.type).toBe("down");
  });

  it("con V ≥ 1,7 × V del ataque va primero; si el atacante cae, el original no llega", () => {
    const att = a(
      { v: "", precision: "10", dmgD: "5" },
      { hp: 1, hpMax: 100, attacks: ["ranged"] },
    );
    const { events, ctx } = run([att, b({ v: "17", dmg: "7" }, { hp: 10 })], {
      allowed: ["counter"],
      kind: "ranged",
    });
    expect(ofType(events, "counter")[0]).toMatchObject({ first: true, vCounter: 17, vAttack: 10 });
    expect(ctx.status.a).toBe("down");
    expect(ofType(events, "damage").every((d) => d.target === "a")).toBe(true);
  });

  it("primero pero sin dejarlo fuera: después entra el ataque original", () => {
    const { events } = run([a(), b({ v: "17", dmg: "1" })], { allowed: ["counter"] });
    expect(ofType(events, "counter")[0]?.first).toBe(true);
    expect(ofType(events, "damage").some((d) => d.target === "b" && d.cause === "hit")).toBe(true);
  });

  it("sin ataque propio solo recibe el golpe", () => {
    const { events } = run([a(), b({}, { attacks: [] })], { allowed: ["counter"] });
    expect(ofType(events, "counter")).toHaveLength(0);
    expect(ofType(events, "damage")).toHaveLength(1);
  });
});
