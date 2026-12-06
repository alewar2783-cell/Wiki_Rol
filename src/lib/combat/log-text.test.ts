import { describe, expect, it } from "vitest";
import type { CombatEvent } from "@/engines/combat/events";
import { rolleandou } from "@/engines/combat/rolleandou/fight";
import { runFight, type FightResult } from "@/engines/combat/system";
import { lobo, lyra, ogro, tanque } from "@/engines/combat/test-fixtures";
import type { CombatAbility } from "@/engines/combat/ability";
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

  it("escribe el uso de una habilidad con su costo y el maná que queda", () => {
    const ability = (
      over: Partial<Extract<CombatEvent, { type: "ability" }>> = {},
    ): CombatEvent => ({
      type: "ability",
      round: 1,
      who: "lyra",
      abilityId: "a1",
      name: "Disparo certero",
      target: "ogro",
      manaCost: 0,
      manaBefore: 20,
      manaAfter: 20,
      usesLeft: null,
      ...over,
    });
    expect(text(ability())).toBe("Lyra usa «Disparo certero» contra Ogro (−0 Maná, queda 20)");
    expect(text(ability({ manaCost: 2.5, manaAfter: 17.5, usesLeft: 2 }))).toBe(
      "Lyra usa «Disparo certero» contra Ogro (−2,5 Maná, queda 17,5; usos que le quedan: 2)",
    );
    expect(text(ability({ target: "lyra" }))).toContain("sobre sí");
    // Dos combatientes con el mismo nombre: manda el id, no el nombre
    const twins = logLines([ability({ target: "lobo" })], { lyra: "Lobo", lobo: "Lobo" })[0]?.text;
    expect(twins).toContain("contra Lobo");
    expect(twins).not.toContain("sobre sí");
    const withAbility = { ...attack, ability: "Disparo certero" } as CombatEvent;
    expect(text(withAbility)).toContain("Ogro ataca a Lyra cuerpo a cuerpo con «Disparo certero»:");
  });

  it("escribe la concentración y la interrupción", () => {
    expect(
      text({
        type: "concentrate",
        round: 1,
        who: "lyra",
        ability: "Rayo",
        chance: 60,
        success: true,
      }),
    ).toBe("Lyra se concentra para «Rayo» (60 % de lograrlo): lo logra");
    expect(
      text({
        type: "concentrate",
        round: 1,
        who: "lyra",
        ability: "Rayo",
        chance: 60,
        success: false,
      }),
    ).toContain("no lo logra");
    const check = (hit: boolean, lost: boolean): CombatEvent => ({
      type: "concentration-check",
      round: 1,
      who: "lyra",
      hit,
      chance: 40,
      lost,
    });
    expect(text(check(true, true))).toBe(
      "Lyra recibe un golpe mientras se concentra: 40 % de perder la concentración, la pierde",
    );
    expect(text(check(false, false))).toContain("no lo golpean");
    expect(text(check(false, false))).toContain("la mantiene");
    const interrupt = {
      ...attack,
      source: "interrupt",
      attacker: "ogro",
      target: "lyra",
    } as CombatEvent;
    expect(text(interrupt)).toContain("Ogro aprovecha para interrumpir a Lyra cuerpo a cuerpo");
  });

  it("escribe cada tirada de la tabla de azar", () => {
    const rollEvent = (
      over: Partial<Extract<CombatEvent, { type: "effect-roll" }>>,
    ): CombatEvent => ({
      type: "effect-roll",
      round: 1,
      attacker: "lyra",
      target: "ogro",
      name: "Disparo certero",
      chance: 50,
      success: true,
      picked: "Pierna",
      byAttacker: true,
      ...over,
    });
    expect(text(rollEvent({}))).toBe(
      "«Disparo certero»: 50 % de efecto, sale. Lyra apunta a: Pierna",
    );
    expect(text(rollEvent({ byAttacker: false }))).toBe(
      "«Disparo certero»: 50 % de efecto, sale: Pierna",
    );
    expect(text(rollEvent({ success: false, picked: null }))).toBe(
      "«Disparo certero»: 50 % de efecto, no sale",
    );
    expect(text(rollEvent({ picked: null, byAttacker: false }))).toBe(
      "«Disparo certero»: 50 % de efecto, sale",
    );
  });

  it("escribe cuándo empieza, hace daño y termina un efecto", () => {
    const start = (over: Partial<Extract<CombatEvent, { type: "effect-start" }>>): CombatEvent => ({
      type: "effect-start",
      round: 1,
      target: "ogro",
      name: "Pierna",
      turns: null,
      modifiers: [{ stat: "v", op: "flat", value: -4, appliesTo: "both" }],
      damagePerTurn: null,
      renewed: false,
      ...over,
    });
    expect(text(start({}))).toBe("Ogro: Pierna (V −4) hasta que lo curen");
    expect(
      text(
        start({
          turns: 2,
          modifiers: [
            { stat: "dmg", op: "percent", value: 20, appliesTo: "roll" },
            { stat: "f", op: "flat", value: 1.5, appliesTo: "max" },
          ],
          damagePerTurn: "3",
          renewed: true,
        }),
      ),
    ).toBe(
      "Ogro: Pierna (DMG +20 % en la tirada, F +1,5 en el máximo, sangra 3 por turno) durante 2 turnos (se renueva)",
    );
    expect(text(start({ turns: 1, modifiers: [] }))).toBe("Ogro: Pierna durante 1 turno");
    expect(text({ type: "effect-end", round: 3, target: "ogro", name: "Pierna" })).toBe(
      "Ogro: se termina «Pierna»",
    );
    const bleed: CombatEvent = {
      type: "damage",
      round: 2,
      target: "ogro",
      from: "ogro",
      amount: 3,
      cause: "bleed",
      hpBefore: 20,
      hpAfter: 17,
    };
    expect(text(bleed)).toBe("Ogro sangra: 3 (HP 20 → 17)");
  });

  it("deja el sangrado y el fin de un efecto al margen del turno, sin colgar de un ataque", () => {
    const lines = logLines(
      [
        { type: "turn", round: 2, combatant: "ogro" },
        { type: "effect-end", round: 2, target: "ogro", name: "Pierna" },
        {
          type: "damage",
          round: 2,
          target: "ogro",
          from: "ogro",
          amount: 3,
          cause: "bleed",
          hpBefore: 20,
          hpAfter: 17,
        },
      ],
      names,
    );
    expect(lines.map((l) => l.depth)).toEqual([0, 0, 0]);
  });

  it("escribe lo que piensa sobre concentrarse y sobre la parte del cuerpo, con la estimación marcada", () => {
    const concentrate: CombatEvent = {
      type: "think",
      round: 1,
      who: "lyra",
      topic: "concentrate",
      scored: {
        choice: true,
        options: [
          { option: false, score: 0, note: "usa lo mejor que tiene sin concentrarse" },
          { option: true, score: 2.34, note: "≈ Rayo: 60 % de salir" },
        ],
      },
    };
    const c = text(concentrate);
    expect(c).toContain("no concentrarse (puntaje 0,0: usa lo mejor");
    expect(c).toContain("→ concentrarse (puntaje 2,3: ≈ Rayo");
    const part: CombatEvent = {
      type: "think",
      round: 1,
      who: "lyra",
      topic: "part",
      labels: ["Torso", "Pierna"],
      scored: {
        choice: 1,
        options: [
          { option: 0, score: 1, note: "≈ ventaja ~1 contra Ogro" },
          { option: 1, score: 3, note: "≈ ventaja ~3 contra Ogro" },
        ],
      },
    };
    const p = text(part);
    expect(p).toContain("→ Pierna (puntaje 3,0: ≈ ventaja ~3 contra Ogro)");
    expect(p).toContain("Torso (puntaje 1,0");
  });

  it("muestra redondeado el daño de un crítico con decimales y marca la tirada ajustada", () => {
    const crit = { ...attack, crit: true, power: 7.5 } as CombatEvent;
    expect(text(crit)).toContain("el daño se duplica: 8");
    const adjusted = {
      ...attack,
      speed: roll("1d10", 9, "1d10 [7] = 7 → 9 (con ajustes)"),
    } as CombatEvent;
    expect(text(adjusted)).toContain("V 1d10 [7] = 7 → 9 (con ajustes)");
  });

  it("con una pelea real con una habilidad que sangra, cuenta uso, efecto y sangrado y el resumen lo nombra", () => {
    const wound: CombatAbility = {
      id: "herida",
      name: "Herida",
      manaCost: 0,
      usesLeft: null,
      enabled: true,
      combat: {
        type: "attack",
        target: "enemy",
        attack: "melee",
        damageMult: "0",
        critBonus: 0,
        concentration: null,
        onHit: [
          {
            chance: 100,
            pick: "random",
            options: [{ label: "Sangrado", modifiers: [], damagePerTurn: "5", then: [] }],
          },
        ],
      },
    };
    const fixed = { dmg: "6", f: "", precision: "", dmgD: "", dmgM: "" };
    const result = runFight(rolleandou, {
      seed: 1,
      combatants: [
        { ...lyra, stats: { ...fixed, v: "20" }, attacks: ["melee"], abilities: [wound] },
        { ...ogro, stats: { ...fixed, v: "1" }, hp: 40, hpMax: 40 },
      ],
    });
    const texts = logLines(result.events, names).map((l) => l.text);
    expect(texts.some((x) => x.startsWith("Lyra usa «Herida» contra Ogro (−0 Maná"))).toBe(true);
    expect(texts).toContain("«Herida»: 100 % de efecto, sale: Sangrado");
    expect(texts).toContain("Ogro: Sangrado (sangra 5 por turno) hasta que lo curen");
    expect(texts.some((x) => x.startsWith("Ogro sangra: 5 (HP "))).toBe(true);
    for (const x of texts) expect(x).not.toContain("undefined");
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
  it("agrega con qué efectos termina cada uno, sin repetir los partidos en grupos", () => {
    const effect = (name: string) => ({
      key: name,
      name,
      modifiers: [],
      damagePerTurn: null,
      turnsLeft: null,
    });
    const withEffects = {
      ...base,
      effects: { ogro: [effect("Pierna"), effect("Torso"), effect("Pierna")], lobo: [] },
    } as FightResult;
    const lines = fightSummary(withEffects, names, sides);
    expect(lines).toContain("Ogro: 0/40 HP (fuera de combate), con: Pierna, Torso");
    expect(lines).toContain("Lyra: 11/20 HP");
    expect(lines).toContain("Lobo: 6/12 HP (huyó)");
  });
});
