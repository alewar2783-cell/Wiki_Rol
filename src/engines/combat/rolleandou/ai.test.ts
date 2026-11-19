import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import { lobo, lyra, ogro, tanque } from "../test-fixtures";
import { ALL_DEFENSES } from "../types";
import {
  chooseDefense,
  chooseInterposer,
  chooseTieResponse,
  chooseTurn,
  PERSONALITY,
  wantsToContinueLoop,
  wantsToPursue,
} from "./ai";

const rng = createRng(1);
const view2 = { round: 1, combatants: [lyra, ogro] };

describe("chooseDefense", () => {
  it("Lyra rápida contra el Ogro lento elige Esquivar, también con poca vida", () => {
    expect(chooseDefense(lyra, ogro, "melee", ALL_DEFENSES, rng).choice).toBe("dodge");
    expect(chooseDefense({ ...lyra, hp: 6 }, ogro, "melee", ALL_DEFENSES, rng).choice).toBe(
      "dodge",
    );
  });

  it("sin esquivar ni desviar, bloquea o contraataca", () => {
    expect(["block", "counter"]).toContain(
      chooseDefense(lyra, ogro, "melee", ["block", "counter"], rng).choice,
    );
  });

  it("cada opción trae su puntaje y una nota", () => {
    const r = chooseDefense(lyra, ogro, "melee", ALL_DEFENSES, rng);
    expect(r.options).toHaveLength(4);
    expect(r.options.every((o) => o.note.length > 0)).toBe(true);
    expect(chooseDefense(lyra, ogro, "melee", ["block"], rng).options).toHaveLength(1);
  });

  it("es determinista para un mismo azar", () => {
    expect(chooseDefense(lyra, ogro, "melee", ALL_DEFENSES, createRng(5))).toEqual(
      chooseDefense(lyra, ogro, "melee", ALL_DEFENSES, createRng(5)),
    );
  });

  it("una estimación (≈) se puede elegir igual", () => {
    const huge = { ...lyra, stats: { ...lyra.stats, v: "100d1000" } };
    const r = chooseDefense(huge, ogro, "melee", ALL_DEFENSES, createRng(2));
    expect(r.options.some((o) => o.note.startsWith("≈"))).toBe(true);
    expect(ALL_DEFENSES).toContain(r.choice);
  });

  it("con V y daño enormes de los dos lados, decide en menos de 1000 ms", () => {
    const big = { ...lyra, stats: { ...lyra.stats, v: "1d400", dmg: "4d100" } };
    const bigFoe = { ...ogro, stats: { ...ogro.stats, v: "1d400", dmg: "4d100" } };
    const t0 = performance.now();
    chooseDefense(big, bigFoe, "melee", ALL_DEFENSES, createRng(3));
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});

describe("chooseTurn", () => {
  const view = { round: 3, combatants: [lyra, { ...ogro, hp: 4 }, { ...lobo, hp: 2 }] };

  it("ataca al Ogro casi muerto para terminar", () => {
    expect(chooseTurn(lyra, view, rng).choice).toMatchObject({ kind: "attack", target: ogro.id });
  });

  it("personalidad: el berserker ataca con 1 HP; el cauto sin «Puede rendirse» no se rinde", () => {
    expect(chooseTurn({ ...lyra, hp: 1, personality: "berserker" }, view2, rng).choice.kind).toBe(
      "attack",
    );
    expect(
      chooseTurn({ ...lyra, hp: 1, personality: "cautious", canSurrender: false }, view2, rng)
        .choice.kind,
    ).not.toBe("surrender");
  });

  it("el cauto malherido huye, y se rinde si puede", () => {
    const hurt = { ...lyra, hp: 1, personality: "cautious" as const };
    expect(chooseTurn(hurt, view2, rng).choice.kind).toBe("flee");
    expect(chooseTurn({ ...hurt, canSurrender: true }, view2, rng).choice.kind).toBe("surrender");
  });

  it("sin ataques básicos ni razón para huir, espera; sin enemigos también", () => {
    expect(chooseTurn({ ...lyra, attacks: [] }, view2, rng).choice).toEqual({ kind: "wait" });
    const sinDanio = { ...lyra, stats: { ...lyra.stats, dmg: "" }, attacks: ["melee" as const] };
    expect(chooseTurn(sinDanio, view2, rng).choice).toEqual({ kind: "wait" });
    expect(chooseTurn(lyra, { round: 1, combatants: [lyra] }, rng).choice).toEqual({
      kind: "wait",
    });
  });

  it("solo ofrece los ataques que tienen sus dados", () => {
    const kinds = chooseTurn(lyra, view2, rng).options.map((o) =>
      o.option.kind === "attack" ? o.option.attack : "",
    );
    expect(kinds.sort()).toEqual(["melee", "ranged"]);
  });
});

describe("chooseInterposer", () => {
  const lowLobo = { ...lobo, hp: 2 };

  it("Lyra con poca vida no se interpone; el tanque con la vida llena sí", () => {
    const weak = { round: 3, combatants: [{ ...lyra, hp: 4 }, ogro, lowLobo] };
    expect(chooseInterposer(lowLobo, ogro, "melee", weak, rng).choice).toBeNull();
    const strong = { round: 3, combatants: [tanque, ogro, lowLobo] };
    const r = chooseInterposer(lowLobo, ogro, "melee", strong, rng);
    expect(r.choice).toBe(tanque.id);
    expect(r.options).toHaveLength(2);
  });

  it("nadie se interpone si el aliado no corre peligro", () => {
    const view = { round: 1, combatants: [tanque, lobo, lyra] };
    expect(chooseInterposer(tanque, lobo, "melee", view, rng).choice).toBeNull();
  });
});

describe("chooseTieResponse", () => {
  it("elige una de las dos respuestas, con puntajes", () => {
    const r = chooseTieResponse(lyra, ogro, rng);
    expect(["improvised", "weakBlock"]).toContain(r.choice);
    expect(r.options).toHaveLength(2);
  });

  it("el tanque contra uno flojo devuelve el golpe; el frágil contra el Ogro bloquea débil", () => {
    expect(chooseTieResponse(tanque, lobo, rng).choice).toBe("improvised");
    expect(chooseTieResponse({ ...lyra, hp: 5 }, ogro, rng).choice).toBe("weakBlock");
  });
});

describe("persecución y loop", () => {
  it("persigue según personalidad y velocidad", () => {
    const view = { round: 1, combatants: [lyra, ogro] };
    expect(wantsToPursue(lyra, ogro, view)).toBe(true);
    expect(wantsToPursue(ogro, lyra, view)).toBe(false);
    expect(wantsToPursue({ ...ogro, personality: "berserker" }, lyra, view)).toBe(true);
    expect(wantsToPursue({ ...lyra, personality: "cautious", hp: 5 }, ogro, view)).toBe(false);
    expect(wantsToPursue({ ...lyra, personality: "cautious" }, ogro, view)).toBe(true);
    expect(wantsToPursue({ ...lyra, hp: 0 }, ogro, view)).toBe(false);
    expect(wantsToPursue(lyra, lobo, view)).toBe(false);
    // un aliado herido lo necesita: los equilibrados se quedan, los temerarios no
    const withHurtAlly = { round: 1, combatants: [lyra, ogro, { ...lobo, hp: 2 }] };
    expect(wantsToPursue(lyra, ogro, withHurtAlly)).toBe(false);
    expect(wantsToPursue({ ...lyra, personality: "reckless" }, ogro, withHurtAlly)).toBe(true);
  });

  it("sigue el loop salvo que esté muy herido y peor que el otro", () => {
    expect(wantsToContinueLoop(lyra, ogro)).toBe(true);
    expect(wantsToContinueLoop({ ...lyra, hp: 1 }, ogro)).toBe(false);
    expect(wantsToContinueLoop({ ...lyra, hp: 1, personality: "berserker" }, ogro)).toBe(true);
    expect(wantsToContinueLoop({ ...lyra, hp: 1 }, { ...ogro, hp: 1 })).toBe(true);
  });

  it("el berserker no huye ni se rinde", () => {
    expect(PERSONALITY.berserker.fleeBelow).toBeNull();
    expect(PERSONALITY.berserker.surrenderBelow).toBeNull();
  });
});
