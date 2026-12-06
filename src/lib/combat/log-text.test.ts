import { describe, expect, it } from "vitest";
import type { CombatEvent } from "@/engines/combat/events";
import { rolleandou } from "@/engines/combat/rolleandou/fight";
import { runFight, type FightResult } from "@/engines/combat/system";
import { lobo, lyra, ogro, tanque } from "@/engines/combat/test-fixtures";
import { fightSummary, logLines } from "./log-text";

const names = { lyra: "Lyra", ogro: "Ogro", lobo: "Lobo" };
const roll = (notation: string, total: number, detail: string) => ({ notation, total, detail });
const text = (e: CombatEvent) => logLines([e], names)[0]?.text;

const attack: CombatEvent = {
  type: "attack",
  round: 1,
  attacker: "ogro",
  target: "lyra",
  kind: "melee",
  source: "turn",
  depth: 0,
  speed: roll("1d10", 7, "1d10 [7] = 7"),
  damage: roll("3d10", 18, "3d10 [7, 2, 9] = 18"),
  crit: false,
  power: 18,
};

const defense = (over: Partial<Extract<CombatEvent, { type: "defense" }>>): CombatEvent => ({
  type: "defense",
  round: 1,
  defender: "lyra",
  attacker: "ogro",
  defense: "dodge",
  vDef: roll("1d30", 22, "1d30 [22] = 22"),
  dDef: null,
  attackSpeed: 7,
  attackPower: 18,
  result: "avoided",
  partialTo: null,
  partialStat: null,
  ...over,
});

describe("logLines", () => {
  it("escribe el ataque con el desglose de las tiradas", () => {
    expect(text(attack)).toBe(
      "Ogro ataca a Lyra cuerpo a cuerpo: V 1d10 [7] = 7 · DMG 3d10 [7, 2, 9] = 18",
    );
  });

  it("marca el crítico y las otras fuentes de ataque", () => {
    const crit = { ...attack, crit: true, power: 36, source: "counter" } as CombatEvent;
    expect(text(crit)).toContain("Ogro contraataca a Lyra");
    expect(text(crit)).toContain("¡CRÍTICO! el daño se duplica: 36");
  });

  it("escribe las defensas", () => {
    expect(text(defense({}))).toBe("Lyra esquiva: V 1d30 [22] = 22 contra 7 → el ataque falla");
    expect(
      text(
        defense({
          defense: "block",
          vDef: null,
          dDef: roll("1d8", 5, "1d8 [5] = 5"),
          result: "reduced",
        }),
      ),
    ).toBe("Lyra bloquea: DJ 1d8 [5] = 5 contra 18 → el bloqueo reduce el daño");
    const partial = text(
      defense({
        defense: "deflect",
        dDef: roll("1d8", 5, "1d8 [5] = 5"),
        result: "partial",
        partialTo: "attacker",
        partialStat: "v",
      }),
    );
    expect(partial).toContain("desvía");
    expect(partial).toContain("Ogro recibe una parte, decidida por la velocidad (empujado)");
    expect(text(defense({ defense: "counter", vDef: null, result: "counter" }))).toBe(
      "Lyra elige contraatacar",
    );
  });

  it("escribe el daño con coma decimal y la caída", () => {
    const damage: CombatEvent = {
      type: "damage",
      round: 1,
      target: "lyra",
      from: "ogro",
      amount: 9,
      cause: "hit",
      hpBefore: 20,
      hpAfter: 11,
    };
    expect(text(damage)).toBe("Lyra recibe 9 de daño (20 → 11 HP)");
    expect(text({ ...damage, amount: 2.5, hpBefore: 20.5, hpAfter: 18 })).toBe(
      "Lyra recibe 2,5 de daño (20,5 → 18 HP)",
    );
    expect(text({ ...damage, amount: 0, hpAfter: 20 })).toBe("Lyra no recibe daño (20 HP)");
    expect(text({ type: "down", round: 1, combatant: "lyra" })).toBe("Lyra cae fuera de combate");
  });

  it("escribe lo que piensa con los puntajes de una cifra y sangra", () => {
    const think: CombatEvent = {
      type: "think",
      round: 1,
      who: "ogro",
      topic: "turn",
      scored: {
        choice: { kind: "attack", target: "lyra", attack: "melee" },
        options: [
          {
            option: { kind: "attack", target: "lyra", attack: "melee" },
            score: 4.25,
            note: "mejor",
          },
          { option: { kind: "flee" }, score: -1, note: "" },
        ],
      },
    };
    const line = logLines([think], names)[0]!;
    expect(line.text).toContain("puntaje 4,3");
    expect(line.text).toContain("→ atacar a Lyra cuerpo a cuerpo");
    expect(line.text).toContain("huir (puntaje -1,0)");
    expect(line.depth).toBe(1);
    expect(line.actors).toEqual(["ogro"]);
  });

  it("sangra las reacciones bajo su ataque y deja el turno al margen", () => {
    const lines = logLines(
      [
        { type: "round", round: 1 },
        { type: "turn", round: 1, combatant: "ogro" },
        attack,
        defense({}),
        { ...attack, source: "counter", depth: 1, attacker: "lyra", target: "ogro" } as CombatEvent,
        defense({ defender: "ogro", attacker: "lyra" }),
      ],
      names,
    );
    expect(lines.map((l) => l.depth)).toEqual([0, 0, 0, 1, 1, 2]);
    expect(lines[0]?.text).toBe("Ronda 1");
    expect(lines.every((l) => l.round === 1)).toBe(true);
  });

  it("dice por qué entró cada daño", () => {
    const damage: CombatEvent = {
      type: "damage",
      round: 1,
      target: "lyra",
      from: "ogro",
      amount: 9,
      cause: "weak-block",
      hpBefore: 20,
      hpAfter: 11,
    };
    expect(text(damage)).toBe("Lyra recibe 9 de daño por un bloqueo débil (20 → 11 HP)");
    const causes = ["unguarded", "tie", "block", "deflect", "loop"] as const;
    const texts = causes.map((cause) => text({ ...damage, cause }));
    expect(new Set(texts).size).toBe(causes.length);
    expect(texts.every((x) => x?.includes("de daño por "))).toBe(true);
  });

  it("deja cada evento bajo su ataque aunque haya un contraataque anidado", () => {
    const damage = (target: string, from: string): CombatEvent => ({
      type: "damage",
      round: 1,
      target,
      from,
      amount: 3,
      cause: "hit",
      hpBefore: 20,
      hpAfter: 17,
    });
    const lines = logLines(
      [
        attack,
        defense({ defense: "counter", vDef: null, result: "counter" }),
        { ...attack, source: "counter", depth: 1, attacker: "lyra", target: "ogro" } as CombatEvent,
        defense({ defender: "ogro", attacker: "lyra" }),
        damage("ogro", "lyra"),
        damage("lyra", "ogro"),
      ],
      names,
    );
    expect(lines.map((l) => l.depth)).toEqual([0, 1, 1, 2, 2, 1]);
  });

  it("escribe el inicio, los empates de iniciativa y el final", () => {
    const start = logLines(
      [
        {
          type: "start",
          round: 1,
          order: [
            { id: "lyra", roll: roll("1d30", 20, "1d30 [20] = 20") },
            { id: "ogro", roll: roll("1d10", 5, "1d10 [5] = 5") },
          ],
          down: ["lobo"],
        },
      ],
      names,
    );
    expect(start.map((l) => l.text)).toEqual([
      "Empieza la pelea. Iniciativa: Lyra (1d30 [20] = 20), Ogro (1d10 [5] = 5).",
      "Lobo empieza fuera de combate (0 HP).",
    ]);
    expect(
      text({
        type: "initiative-reroll",
        round: 1,
        rolls: [{ id: "lyra", roll: roll("1d30", 8, "1d30 [8] = 8") }],
      }),
    ).toBe("Empate en la iniciativa, se vuelve a tirar: Lyra (1d30 [8] = 8).");
    const end = (reason: "victory" | "everyone-down" | "round-cap"): CombatEvent => ({
      type: "end",
      round: 4,
      reason,
      winnerSide: null,
    });
    expect(text(end("victory"))).toBe("La pelea termina en la ronda 4: victoria.");
    expect(text(end("everyone-down"))).toBe("La pelea termina en la ronda 4: cayeron todos.");
    expect(text(end("round-cap"))).toBe("La pelea termina en la ronda 4: tope de rondas.");
  });

  it("escribe reacción superada, interponerse, expuesto, forcejeo y empujón", () => {
    const exceeded = (farOrReady: boolean): CombatEvent => ({
      type: "reaction-exceeded",
      round: 1,
      attacker: "ogro",
      target: "lyra",
      attackSpeed: 30,
      reaction: 14,
      farOrReady,
    });
    expect(text(exceeded(false))).toBe(
      "Lyra no alcanza a reaccionar: la velocidad del ataque (30) supera su reacción (14)",
    );
    expect(text(exceeded(true))).toContain("todavía puede Bloquear");
    const interpose = (reached: boolean): CombatEvent => ({
      type: "interpose",
      round: 1,
      interposer: "lobo",
      target: "lyra",
      roll: roll("1d12", 9, "1d12 [9] = 9"),
      attackSpeed: 7,
      reached,
    });
    expect(text(interpose(true))).toBe(
      "Lobo se interpone por Lyra: V 1d12 [9] = 9 contra 7 → llega a tiempo y recibe el ataque",
    );
    expect(text(interpose(false))).toBe(
      "Lobo se interpone por Lyra: V 1d12 [9] = 9 contra 7 → no llega a tiempo",
    );
    expect(text({ type: "exposed", round: 1, defender: "lyra", attacker: "ogro" })).toBe(
      "Lyra queda expuesto: Ogro le da un ataque extra",
    );
    expect(
      text({
        type: "loop-round",
        round: 1,
        n: 2,
        attacker: "ogro",
        defender: "lyra",
        attackerDamage: roll("3d10", 18, "3d10 [7, 2, 9] = 18"),
        attackerCrit: true,
        attackerPower: 36,
        defenderDamage: roll("1d8", 5, "1d8 [5] = 5"),
        defenderCrit: false,
        defenderPower: 5,
      }),
    ).toBe("Forcejeo, vuelta 2: Ogro 3d10 [7, 2, 9] = 18 (crítico) contra Lyra 1d8 [5] = 5");
    expect(text({ type: "pushed", round: 1, target: "lyra", by: "ogro" })).toBe(
      "Ogro empuja a Lyra",
    );
  });

  it("escribe huida, persecución y rendición", () => {
    expect(text({ type: "flee", round: 2, combatant: "lyra", success: true, pursuer: null })).toBe(
      "Lyra huye del combate y nadie lo persigue",
    );
    expect(
      text({ type: "flee", round: 2, combatant: "lyra", success: false, pursuer: "ogro" }),
    ).toBe("Lyra intenta huir pero Ogro lo alcanza");
    expect(
      text({
        type: "pursue",
        round: 2,
        pursuer: "ogro",
        fleeing: "lyra",
        pursuerRoll: roll("1d10", 4, "1d10 [4] = 4"),
        fleeRoll: roll("1d30", 9, "1d30 [9] = 9"),
      }),
    ).toBe("Ogro persigue a Lyra: V 1d10 [4] = 4 contra V 1d30 [9] = 9");
    expect(text({ type: "surrender", round: 3, combatant: "lobo" })).toBe("Lobo se rinde");
  });

  it("escribe el contraataque y los empates", () => {
    expect(
      text({
        type: "counter",
        round: 1,
        who: "lyra",
        target: "ogro",
        kind: "melee",
        free: false,
        first: true,
        vCounter: 12,
        vAttack: 7,
      }),
    ).toBe("Lyra contraataca a Ogro cuerpo a cuerpo (V 12 contra 7: va antes que el ataque)");
    expect(
      text({
        type: "tie-response",
        round: 1,
        defender: "lyra",
        attacker: "ogro",
        response: "weakBlock",
        tieV: 7,
        dDef: roll("1d8", 5, "1d8 [5] = 5"),
        damage: 13,
      }),
    ).toContain("bloqueo débil: DJ 1d8 [5] = 5 (cuenta la mitad) → entran 13 de daño");
  });

  it("con una pelea real, ningún evento queda sin escribir", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const result = runFight(rolleandou, {
        seed,
        combatants: [
          { ...lyra, personality: "reckless", canSurrender: true },
          { ...tanque, personality: "cautious" },
          { ...ogro, personality: "berserker" },
          { ...lobo, side: 1, canSurrender: true, personality: "cautious" },
        ],
      });
      const all = { lyra: "Lyra", ogro: "Ogro", lobo: "Lobo", tanque: "Tanque" };
      for (const event of result.events) {
        const lines = logLines([event], all);
        expect(lines.length, event.type).toBeGreaterThan(0);
        for (const l of lines) {
          expect(l.text.trim(), event.type).not.toBe("");
          expect(l.text).not.toContain("undefined");
          expect(l.text).not.toContain("[object");
        }
      }
    }
  }, 30_000);
});

describe("fightSummary", () => {
  const base: FightResult = {
    events: [],
    end: { type: "end", round: 4, reason: "victory", winnerSide: 0 },
    rounds: 4,
    final: [
      { ...lyra, hp: 11 },
      { ...ogro, hp: 0 },
      { ...lobo, hp: 6 },
    ],
    status: { lyra: "active", ogro: "down", lobo: "fled" },
    effects: {},
  };
  const sides = { 0: "Bando 1", 1: "Bando 2" };

  it("dice quién ganó y cómo terminó cada uno, con huidos y rendidos", () => {
    const lines = fightSummary(base, names, sides);
    expect(lines[0]).toBe("Gana Bando 1 en la ronda 4.");
    expect(lines).toContain("Lyra: 11/20 HP");
    expect(lines).toContain("Ogro: 0/40 HP (fuera de combate)");
    expect(lines).toContain("Lobo: 6/12 HP (huyó)");
  });

  it("cubre el tope de rondas, la caída de todos y la rendición", () => {
    const cap = {
      ...base,
      end: { ...base.end, reason: "round-cap", winnerSide: null },
    } as FightResult;
    expect(fightSummary(cap, names, sides)[0]).toBe(
      "Tope de rondas: la pelea se cortó en la ronda 4.",
    );
    const all = {
      ...base,
      end: { ...base.end, reason: "everyone-down", winnerSide: null },
    } as FightResult;
    expect(fightSummary(all, names, sides)[0]).toBe("Cayeron todos en la ronda 4.");
    const surrender = { ...base, status: { ...base.status, lobo: "surrendered" } } as FightResult;
    expect(fightSummary(surrender, names, sides)).toContain("Lobo: 6/12 HP (se rindió)");
  });
});
