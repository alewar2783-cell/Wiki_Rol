import { describe, expect, it } from "vitest";
import type { CombatEvent } from "../events";
import { runFight } from "../system";
import { lobo, lyra, ogro } from "../test-fixtures";
import type { Combatant } from "../types";
import { rolleandou, validateFight } from "./fight";

const cfg = (seed: number) => ({ seed, combatants: [lyra, ogro] });

const ofType = <T extends CombatEvent["type"]>(events: CombatEvent[], type: T) =>
  events.filter((e): e is Extract<CombatEvent, { type: T }> => e.type === type);

/** Un combatiente de dados fijos. */
const fixed = (id: string, side: number, extra: Partial<Combatant> = {}): Combatant => ({
  ...lyra,
  id,
  name: id,
  side,
  stats: { v: "10", dmg: "6", f: "", precision: "", dmgD: "", dmgM: "" },
  ...extra,
});

describe("una pelea completa", () => {
  it("es determinista: misma semilla, mismos eventos", () => {
    expect(runFight(rolleandou, cfg(42)).events).toEqual(runFight(rolleandou, cfg(42)).events);
  });

  it("otra semilla da otra pelea", () => {
    expect(runFight(rolleandou, cfg(1)).events).not.toEqual(runFight(rolleandou, cfg(2)).events);
  });

  it("termina con un bando en pie y nadie del otro activo", () => {
    for (const seed of [1, 2, 3, 42, 99]) {
      const r = runFight(rolleandou, cfg(seed));
      expect(r.end.reason).toBe("victory");
      const standing = r.final.filter((c) => r.status[c.id] === "active");
      expect(new Set(standing.map((c) => c.side)).size).toBe(1);
      expect(standing.every((c) => c.side === r.end.winnerSide)).toBe(true);
      expect(r.events.at(-1)).toBe(r.end);
    }
  });

  it("devuelve copias: los combatientes de entrada no cambian", () => {
    const input = structuredClone(cfg(7).combatants);
    const r = runFight(rolleandou, { seed: 7, combatants: input });
    expect(input).toEqual(cfg(7).combatants);
    expect(r.final.some((c) => c.hp < c.hpMax)).toBe(true);
  });

  it("empieza con start, round y turn en orden y cada evento lleva su ronda", () => {
    const { events, rounds } = runFight(rolleandou, cfg(42));
    expect(events[0]?.type).toBe("start");
    expect(ofType(events, "round")[0]?.round).toBe(1);
    expect(events.every((e) => typeof e.round === "number")).toBe(true);
    expect(Math.max(...events.map((e) => e.round))).toBe(rounds);
  });

  it("el start trae el orden con las tiradas de cada uno", () => {
    const start = ofType(runFight(rolleandou, cfg(42)).events, "start")[0];
    expect(start?.order.map((o) => o.id).sort()).toEqual(["lyra", "ogro"]);
    expect(start?.order[0]?.roll.total).toBeGreaterThanOrEqual(start?.order[1]?.roll.total ?? 0);
  });

  it("con 0 HP empieza fuera de combate y no actúa", () => {
    const zero = runFight(rolleandou, { seed: 1, combatants: [lyra, { ...ogro, hp: 0 }] });
    expect(zero.events.some((e) => e.type === "turn" && e.combatant === ogro.id)).toBe(false);
    expect(ofType(zero.events, "start")[0]?.down).toEqual(["ogro"]);
    expect(zero.status.ogro).toBe("down");
    expect(zero.end).toMatchObject({ reason: "victory", winnerSide: 0 });
    expect(zero.rounds).toBe(0);
  });

  it("si todos empiezan fuera de combate: nadie gana", () => {
    const r = runFight(rolleandou, {
      seed: 1,
      combatants: [
        { ...lyra, hp: 0 },
        { ...ogro, hp: 0 },
      ],
    });
    expect(r.end).toMatchObject({ reason: "everyone-down", winnerSide: null });
  });

  it("nadie puede atacar: tope de rondas, sin colgarse", () => {
    const idle = runFight(rolleandou, {
      seed: 1,
      maxRounds: 5,
      combatants: [
        { ...lyra, attacks: [] },
        { ...ogro, attacks: [] },
      ],
    });
    expect(idle.end.reason).toBe("round-cap");
    expect(idle.end.winnerSide).toBeNull();
    expect(idle.rounds).toBe(5);
    expect(ofType(idle.events, "round")).toHaveLength(5);
  });

  it("stat vacía tira 0 y el ataque sin su dado no se ofrece", () => {
    const noRange = { ...lyra, stats: { ...lyra.stats, precision: "", dmgD: "" } };
    const { events } = runFight(rolleandou, { seed: 3, combatants: [noRange, ogro] });
    expect(ofType(events, "attack").some((e) => e.attacker === "lyra")).toBe(true);
    expect(ofType(events, "attack").some((e) => e.kind === "ranged")).toBe(false);
  });

  it("tres bandos: gana el último en pie", () => {
    const third = { ...lobo, id: "lobo", side: 2 };
    const r = runFight(rolleandou, { seed: 5, combatants: [lyra, ogro, third] });
    expect(r.end.reason).toBe("victory");
  });

  it("los muertos no tienen turno", () => {
    const { events } = runFight(rolleandou, cfg(11));
    const downAt = new Map<string, number>();
    events.forEach((e, i) => e.type === "down" && downAt.set(e.combatant, i));
    events.forEach((e, i) => {
      if (e.type === "turn") expect(i < (downAt.get(e.combatant) ?? Infinity)).toBe(true);
    });
  });
});

describe("el final", () => {
  it("la acción decisiva no deja nada resuelto después de lo que la decide", () => {
    for (const seed of [1, 2, 3, 42, 99]) {
      const { events } = runFight(rolleandou, cfg(seed));
      expect(events.at(-1)?.type).toBe("end");
      expect(["down", "flee", "surrender"]).toContain(events.at(-2)?.type);
    }
  });

  it("una pelea ya decidida entrega start y end en el primer next()", () => {
    const fight = rolleandou.createFight({ seed: 1, combatants: [lyra, { ...ogro, hp: 0 }] });
    expect(fight.done).toBe(false);
    const types = fight.next().map((e) => e.type);
    expect(types).toEqual(["start", "end"]);
    expect(fight.done).toBe(true);
    expect(fight.result().end.reason).toBe("victory");
  });
});

describe("la iniciativa", () => {
  it("el empate vuelve a tirar entre los empatados", () => {
    const tied = [fixed("a", 0), fixed("b", 1)];
    const r = runFight(rolleandou, { seed: 1, maxRounds: 3, combatants: tied });
    expect(ofType(r.events, "initiative-reroll").length).toBeGreaterThan(0);
    expect(ofType(r.events, "start")[0]?.order.map((o) => o.id)).toEqual(["a", "b"]);
  });

  it("un empate que se rompe al volver a tirar", () => {
    const dice = (id: string, side: number) =>
      fixed(id, side, { stats: { ...lyra.stats, v: "1d2" } });
    const events = [1, 2, 3, 4, 5, 6].flatMap(
      (seed) =>
        runFight(rolleandou, {
          seed,
          maxRounds: 1,
          combatants: [dice("a", 0), dice("b", 1), dice("c", 1)],
        }).events,
    );
    expect(ofType(events, "initiative-reroll").length).toBeGreaterThan(0);
  });
});

describe("huir y rendirse", () => {
  const runner = (extra: Partial<Combatant>) =>
    fixed("runner", 0, { hp: 2, hpMax: 20, attacks: [], ...extra });

  it("sin perseguidor, huye y sale de la pelea", () => {
    const chaser = fixed("chaser", 1, { stats: { ...lyra.stats, v: "5", dmg: "1" } });
    const r = runFight(rolleandou, {
      seed: 1,
      combatants: [runner({ stats: { ...lyra.stats, v: "30" } }), chaser],
    });
    expect(ofType(r.events, "flee")[0]).toMatchObject({
      combatant: "runner",
      success: true,
      pursuer: null,
    });
    expect(r.status.runner).toBe("fled");
    expect(r.end).toMatchObject({ reason: "victory", winnerSide: 1 });
  });

  it("con un perseguidor más lento (V mayor) huye con éxito", () => {
    const chaser = fixed("chaser", 1, {
      personality: "berserker",
      stats: { ...lyra.stats, v: "5" },
    });
    const r = runFight(rolleandou, {
      seed: 1,
      combatants: [runner({ stats: { ...lyra.stats, v: "30" } }), chaser],
    });
    expect(ofType(r.events, "pursue")[0]).toMatchObject({ pursuer: "chaser", fleeing: "runner" });
    expect(ofType(r.events, "flee")[0]).toMatchObject({ success: true, pursuer: "chaser" });
    expect(r.status.runner).toBe("fled");
  });

  it("con un perseguidor más veloz no escapa", () => {
    const chaser = fixed("chaser", 1, {
      personality: "berserker",
      stats: { ...lyra.stats, v: "30" },
    });
    const r = runFight(rolleandou, {
      seed: 1,
      combatants: [runner({ stats: { ...lyra.stats, v: "5" } }), chaser],
    });
    expect(ofType(r.events, "flee")[0]).toMatchObject({ success: false, pursuer: "chaser" });
    expect(r.status.runner).not.toBe("fled");
  });

  it("persigue el más veloz de los perseguidores", () => {
    const slow = fixed("slow", 1, { personality: "berserker", stats: { ...lyra.stats, v: "5" } });
    const quick = fixed("quick", 1, { personality: "berserker", stats: { ...lyra.stats, v: "9" } });
    const r = runFight(rolleandou, {
      seed: 1,
      combatants: [runner({ stats: { ...lyra.stats, v: "30" } }), slow, quick],
    });
    expect(ofType(r.events, "pursue")[0]?.pursuer).toBe("quick");
  });

  it("se rinde solo con «Puede rendirse»", () => {
    const foe = fixed("foe", 1, { stats: { ...lyra.stats, v: "5", dmg: "1" } });
    const yes = runFight(rolleandou, {
      seed: 1,
      combatants: [runner({ hp: 1, canSurrender: true }), foe],
    });
    expect(ofType(yes.events, "surrender")[0]?.combatant).toBe("runner");
    expect(yes.status.runner).toBe("surrendered");

    const no = runFight(rolleandou, {
      seed: 1,
      combatants: [runner({ hp: 1, canSurrender: false }), foe],
    });
    expect(ofType(no.events, "surrender")).toHaveLength(0);
  });
});

describe("paso a paso", () => {
  it("cada next() resuelve una acción y juntos dan los mismos eventos que la pelea entera", () => {
    const fight = rolleandou.createFight(cfg(42));
    const collected: CombatEvent[] = [];
    let steps = 0;
    while (!fight.done) {
      const batch = fight.next();
      expect(batch.length).toBeGreaterThan(0);
      expect(batch.filter((e) => e.type === "turn").length).toBeLessThanOrEqual(1);
      collected.push(...batch);
      steps += 1;
    }
    expect(fight.next()).toEqual([]);
    expect(collected).toEqual(fight.result().events);
    expect(collected).toEqual(runFight(rolleandou, cfg(42)).events);
    expect(steps).toBeGreaterThan(1);
  });

  it("el tope de rondas se detecta al terminar la última acción", () => {
    const fight = rolleandou.createFight({
      seed: 1,
      maxRounds: 1,
      combatants: [
        { ...lyra, attacks: [] },
        { ...ogro, attacks: [] },
      ],
    });
    fight.next();
    expect(fight.done).toBe(false);
    fight.next();
    expect(fight.done).toBe(true);
    expect(fight.result().end.reason).toBe("round-cap");
  });
});

describe("validateFight", () => {
  it("pide al menos dos bandos", () => {
    expect(validateFight([lyra])).toMatch(/dos bandos/i);
    expect(validateFight([lyra, lobo])).toMatch(/dos bandos/i);
  });

  it("hasta 6 bandos y 24 combatientes", () => {
    const many = (n: number, side: (i: number) => number) =>
      Array.from({ length: n }, (_, i) => fixed(`c${i}`, side(i)));
    expect(validateFight(many(7, (i) => i))).toMatch(/6 bandos/);
    expect(validateFight(many(25, (i) => i % 2))).toMatch(/24 combatientes/);
    expect(validateFight(many(24, (i) => i % 6))).toBeNull();
    expect(validateFight([lyra, ogro])).toBeNull();
  });

  it("una pelea inválida no se arma", () => {
    expect(() => rolleandou.createFight({ seed: 1, combatants: [lyra] })).toThrow(/dos bandos/i);
  });
});
