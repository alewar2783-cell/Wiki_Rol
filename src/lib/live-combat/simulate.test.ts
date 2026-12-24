import { describe, expect, it } from "vitest";
import type { AbilityCombat } from "@/engines/combat/ability";
import {
  addNote,
  type FighterInput,
  finish,
  get,
  makeFighter,
  putEffect,
  setHidden,
  showNote,
  startFight,
} from "./fight";
import { playerView, tableView } from "./player-view";
import { fightSchema } from "./schema";
import { applyOutcome, outcomeOf, playTurn, simulate } from "./simulate";
import type { Fight } from "./types";

const NIRA = "11111111-1111-4111-8111-111111111111";
const poison: AbilityCombat = {
  type: "attack",
  target: "enemy",
  attack: "melee",
  damageMult: "3",
  critBonus: 0,
  concentration: null,
  onHit: [
    {
      chance: 100,
      pick: "random",
      options: [
        {
          label: "Veneno",
          damagePerTurn: "2",
          modifiers: [{ stat: "v", op: "flat", value: "-1", appliesTo: "roll", turns: 3 }],
          then: [],
        },
      ],
    },
  ],
};
const person = (name: string, extra: Partial<FighterInput> = {}) =>
  makeFighter({
    name,
    stats: { v: "1d10", precision: "1d10", f: "1d4", dmg: "1d6", dmgD: "", dmgM: "" },
    hp: 40,
    hpMax: 40,
    mana: 10,
    manaMax: 10,
    abilities: [],
    ...extra,
  });
const duel = (nira: Partial<FighterInput> = {}, wolf: Partial<FighterInput> = {}): Fight =>
  startFight([person("Nira", { pj: NIRA, ...nira }), person("Lobo", { side: "enemy", ...wolf })]);
const nira = (f: Fight) => f.people.find((c) => c.name === "Nira")!;
const wolf = (f: Fight) => f.people.find((c) => c.name === "Lobo")!;

describe("simular la pelea", () => {
  it("lleva el final a la pelea y se puede guardar", () => {
    const f = duel();
    const sim = simulate(f, 7);
    if (typeof sim === "string") throw new Error(sim);
    const outcome = outcomeOf(f, sim, null);
    applyOutcome(f, outcome);
    for (const end of sim.result.final) expect(get(f, end.id)!.hp).toBe(end.hp);
    expect(f.people.filter((c) => c.status === "in")).toHaveLength(1);
    expect(f.round).toBe(sim.result.rounds);
    expect(fightSchema.safeParse(f).success).toBe(true);
  });

  it("al cortar en una ronda, cada uno queda como estaba al empezarla", () => {
    const f = duel();
    const sim = simulate(f, 7);
    if (typeof sim === "string") throw new Error(sim);
    const cut = [...sim.cuts.keys()][1]!;
    const hurt = (id: string) =>
      sim.result.events.reduce(
        (sum, one) =>
          one.type === "damage" && one.target === id && one.round < cut ? sum + one.amount : sum,
        0,
      );
    applyOutcome(f, outcomeOf(f, sim, cut));
    expect(f.round).toBe(cut);
    expect(f.turn).toBe(f.order[0]);
    for (const c of f.people) expect(c.hp).toBe(40 - hurt(c.id));
  });

  it("sigue desde el turno y la ronda en curso, sin volver a tirar la iniciativa", () => {
    const f = duel();
    f.round = 4;
    f.acted = [f.order[0]!];
    f.turn = f.order[1]!;
    const sim = simulate(f, 3);
    if (typeof sim === "string") throw new Error(sim);
    const turns = sim.result.events.filter((one) => one.type === "turn");
    expect(turns[0]).toMatchObject({ round: 4, combatant: f.order[1] });
    expect(turns[1]).toMatchObject({ round: 5, combatant: f.order[0] });
  });

  it("un solo bando no se puede simular", () => {
    expect(typeof simulate(duel({}, { side: "party" }), 1)).toBe("string");
  });
});

describe("que la app juegue un turno", () => {
  it("no cobra el sangrado que ya cobra el cierre de la ronda", () => {
    const f = duel({ stats: { v: "", precision: "", f: "", dmg: "", dmgD: "", dmgM: "" } });
    f.turn = nira(f).id;
    putEffect(f, [nira(f).id], { name: "Sangrado", damage: 5 }, 3);
    const turn = playTurn(f, 1);
    if (typeof turn === "string") throw new Error(turn);
    const row = turn.outcome.rows.find((one) => one.id === nira(f).id)!;
    expect(row.effects).toEqual([]);
    expect(turn.lines.some((line) => line.text.includes("Sangrado"))).toBe(false);
  });

  it("lo que aplica es la diferencia, y el estado queda con quién lo causó", () => {
    const f = duel(
      {
        stats: { v: "1d100", precision: "", f: "", dmg: "1d6", dmgD: "", dmgM: "" },
        abilities: [
          {
            id: "a",
            name: "Colmillo",
            text: "",
            cost: 2,
            attack: null,
            onHit: "",
            secret: false,
            combat: poison,
            uses: 1,
          },
        ],
      },
      { hp: 60, hpMax: 60, stats: { v: "1", precision: "", f: "", dmg: "", dmgD: "", dmgM: "" } },
    );
    f.turn = nira(f).id;
    const found = Array.from({ length: 40 }, (_, seed) => playTurn(f, seed)).find(
      (one) => typeof one !== "string" && one.outcome.rows.some((row) => row.effects.length > 0),
    );
    if (!found || typeof found === "string") throw new Error("ninguna semilla pegó");
    const lost = found.outcome.rows.find((row) => row.id === wolf(f).id)!;
    wolf(f).hp = 55; // mientras el GM miraba la propuesta, algo cambió
    applyOutcome(f, found.outcome);
    expect(wolf(f).hp).toBe(Math.max(0, 55 - (60 - lost.hp)));
    expect(nira(f).mana).toBe(8);
    expect(nira(f).abilities[0]!.uses).toBe(0);
    const effect = wolf(f).effects.find((one) => one.name === "Veneno")!;
    expect(effect.damage).toBe(2);
    expect(Object.keys(effect.causes)).toEqual([NIRA]);
    expect(fightSchema.safeParse(f).success).toBe(true);
  });
});

describe("notas y Vista de jugador", () => {
  it("una nota es solo del GM hasta que la muestra, y no nombra a un oculto", () => {
    const f = duel();
    f.turn = wolf(f).id;
    f.seen = [{ id: nira(f).id, round: 1 }];
    setHidden(f, wolf(f).id, true);
    addNote(f, "Cruje una rama");
    expect(JSON.stringify([tableView(f), playerView(f, NIRA)])).not.toContain("Cruje");
    showNote(f, f.notes![0]!.id, true);
    const seen = JSON.stringify([tableView(f), playerView(f, NIRA)]);
    expect(seen).toContain("Cruje una rama");
    expect(seen).not.toContain("Lobo");
    finish(f);
    expect(f.summary!.notes).toHaveLength(1);
    expect(fightSchema.safeParse(f).success).toBe(true);
  });

  it("muestra la vida del grupo, y nada de los enemigos ni de la iniciativa", () => {
    const f = duel({ hp: 33 }, { hp: 27, hpMax: 28 });
    for (const c of f.people) c.init = 777;
    const view = tableView(f);
    if (view.state !== "fight") throw new Error(view.state);
    expect(view.list.find((row) => row.pj)!.hp).toEqual({ now: 33, max: 40 });
    expect(view.list.find((row) => !row.pj)).toMatchObject({ hp: null, word: null, effects: [] });
    expect(JSON.stringify(view, (key, value) => (key === "key" ? "" : value))).not.toMatch(
      /777|27|28/,
    );
  });
});
