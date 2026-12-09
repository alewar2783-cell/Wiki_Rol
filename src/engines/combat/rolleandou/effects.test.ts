import { describe, expect, it } from "vitest";
import type { EffectBody } from "../ability";
import type { CombatEvent } from "../events";
import { createRng } from "../rng";
import { maxOf } from "../stats";
import { runFight } from "../system";
import { lyra, ogro } from "../test-fixtures";
import type { Combatant } from "../types";
import { createContext, getCombatant } from "./attack";
import { applyEffect, startTurnEffects } from "./effects";
import { rolleandou } from "./fight";

const body = (over: Partial<EffectBody> = {}): EffectBody => ({
  modifiers: [],
  damagePerTurn: null,
  ...over,
});
const mod = (value: string, turns: number | null = null, stat: "v" | "dmg" = "v") => ({
  stat,
  op: "flat" as const,
  value,
  appliesTo: "both" as const,
  turns,
});

const setup = (extra: Partial<Combatant> = {}) => {
  const a: Combatant = { ...lyra, stats: { ...lyra.stats, v: "1d20" }, ...extra };
  const ctx = createContext([a, ogro], createRng(1));
  return { ctx, a: getCombatant(ctx, "lyra"), o: getCombatant(ctx, "ogro") };
};

const types = (events: CombatEvent[]) => events.map((e) => e.type);

describe("applyEffect", () => {
  it("evalúa el valor con las variables de quien usa la habilidad (ausente = 0)", () => {
    const { ctx, a, o } = setup({ vars: { fuerza: 3 } });
    applyEffect(ctx, "ogro", a, "a1/0", "Golpe", body({ modifiers: [mod("@fuerza + @nada")] }));
    expect(o.mods?.v?.bothFlat).toBe(3);
    expect(ctx.effects.ogro?.[0]?.modifiers[0]?.value).toBe(3);
  });

  it("renovar la misma clave no apila y lo marca como renovado", () => {
    const { ctx, a, o } = setup();
    const b = body({ modifiers: [mod("-4")] });
    applyEffect(ctx, "ogro", a, "a1/0", "Pierna", b, null);
    applyEffect(ctx, "ogro", a, "a1/0", "Pierna", b, null);
    expect(ctx.effects.ogro).toHaveLength(1);
    expect(o.mods?.v?.bothFlat).toBe(-4);
    const starts = ctx.events.filter((e) => e.type === "effect-start");
    expect(starts.map((e) => e.renewed)).toEqual([false, true]);
  });

  it("Pierna + Quebrado suman: V 1d20 con -4 y -5 → máximo 11", () => {
    const { ctx, a, o } = setup();
    applyEffect(ctx, "lyra", ogro, "a1/0.0", "Pierna", body({ modifiers: [mod("-4")] }));
    applyEffect(ctx, "lyra", ogro, "a1/0.0/0.0", "Quebrado", body({ modifiers: [mod("-5")] }));
    expect(maxOf(a, "v")).toBe(11);
    expect(o.mods).toBeUndefined();
  });

  it("modificadores de distinta duración se guardan como efectos separados", () => {
    const { ctx, a } = setup();
    applyEffect(
      ctx,
      "ogro",
      a,
      "a1/0",
      "Mixto",
      body({ modifiers: [mod("-2", 1), mod("-3", null, "dmg")], damagePerTurn: "2" }),
      4,
    );
    expect(ctx.effects.ogro?.map((e) => [e.key, e.turnsLeft, e.damagePerTurn])).toEqual([
      ["a1/0@1", 1, null],
      ["a1/0@null", 4, "2"],
    ]);
  });

  it("renovar un efecto de duraciones partidas renueva cada grupo sin duplicarlo", () => {
    const { ctx, a, o } = setup();
    const split = body({ modifiers: [mod("-2", 1), mod("-3", null, "dmg")], damagePerTurn: "2" });
    applyEffect(ctx, "ogro", a, "a1/0", "Mixto", split, 4);
    startTurnEffects(ctx, o); // el grupo de 1 turno pasa a 0 y el de 4 a 3
    ctx.events.length = 0;
    applyEffect(ctx, "ogro", a, "a1/0", "Mixto", split, 4);
    expect(ctx.effects.ogro?.map((e) => [e.key, e.turnsLeft])).toEqual([
      ["a1/0@1", 1],
      ["a1/0@null", 4],
    ]);
    expect(ctx.events.filter((e) => e.type === "effect-start").map((e) => e.renewed)).toEqual([
      true,
      true,
    ]);
    expect(o.mods?.v?.bothFlat).toBe(-2);
    expect(o.mods?.dmg?.bothFlat).toBe(-3);
  });

  it("un efecto sobre quien ya cayó no hace nada", () => {
    const { ctx, a, o } = setup();
    ctx.status.ogro = "down";
    applyEffect(ctx, "ogro", a, "a1/0", "Pierna", body({ modifiers: [mod("-4")] }));
    expect(ctx.effects.ogro).toBeUndefined();
    expect(o.mods).toBeUndefined();
    expect(ctx.events).toEqual([]);
  });

  it("un sangrado solo no toca los mods y dura lo que dice turns", () => {
    const { ctx, a, o } = setup();
    applyEffect(ctx, "ogro", a, "a1/1", "Herida", body({ damagePerTurn: "3" }), 2);
    expect(o.mods).toBeUndefined();
    expect(ctx.effects.ogro?.[0]).toMatchObject({ key: "a1/1", turnsLeft: 2, damagePerTurn: "3" });
  });

  it("un cuerpo vacío no hace nada", () => {
    const { ctx, a } = setup();
    applyEffect(ctx, "ogro", a, "a1/0", "Nada", body());
    expect(ctx.effects.ogro).toBeUndefined();
    expect(ctx.events).toEqual([]);
  });
});

describe("startTurnEffects", () => {
  it("duración 2: activo en dos turnos propios y effect-end en el tercero", () => {
    const { ctx, a, o } = setup();
    applyEffect(ctx, "ogro", a, "a1/0", "Pierna", body({ modifiers: [mod("-4", 2)] }));
    ctx.events.length = 0;
    startTurnEffects(ctx, o);
    expect(o.mods?.v?.bothFlat).toBe(-4);
    startTurnEffects(ctx, o);
    expect(o.mods?.v?.bothFlat).toBe(-4);
    expect(ctx.events).toEqual([]);
    startTurnEffects(ctx, o);
    expect(types(ctx.events)).toEqual(["effect-end"]);
    expect(o.mods).toBeUndefined();
    expect(ctx.effects.ogro).toEqual([]);
  });

  it("un efecto sin duración no termina", () => {
    const { ctx, a, o } = setup();
    applyEffect(ctx, "ogro", a, "a1/0", "Pierna", body({ modifiers: [mod("-4")] }));
    for (let i = 0; i < 10; i++) startTurnEffects(ctx, o);
    expect(o.mods?.v?.bothFlat).toBe(-4);
  });

  it("los sangrados se suman: 3 + 6 = 9", () => {
    const { ctx, a, o } = setup();
    applyEffect(ctx, "ogro", a, "a1/1", "Herida", body({ damagePerTurn: "3" }));
    applyEffect(ctx, "ogro", a, "a1/1/0", "Quebrado", body({ damagePerTurn: "6" }));
    ctx.events.length = 0;
    startTurnEffects(ctx, o);
    const damages = ctx.events.filter((e) => e.type === "damage");
    expect(damages.map((e) => [e.amount, e.cause, e.from])).toEqual([
      [3, "bleed", "ogro"],
      [6, "bleed", "ogro"],
    ]);
    expect(o.hp).toBe(40 - 9);
  });

  it("el sangrado vence con su duración (no sangra en el turno del fin)", () => {
    const { ctx, a, o } = setup();
    applyEffect(ctx, "ogro", a, "a1/1", "Herida", body({ damagePerTurn: "2" }), 1);
    for (let i = 0; i < 3; i++) startTurnEffects(ctx, o);
    expect(o.hp).toBe(38);
  });

  it("un sangrado que deja en 0 lo saca de combate", () => {
    const { ctx, a, o } = setup();
    o.hp = 2;
    applyEffect(ctx, "ogro", a, "a1/1", "Herida", body({ damagePerTurn: "5" }));
    applyEffect(ctx, "ogro", a, "a1/1/0", "Otra", body({ damagePerTurn: "5" }));
    ctx.events.length = 0;
    startTurnEffects(ctx, o);
    expect(ctx.status.ogro).toBe("down");
    expect(types(ctx.events)).toEqual(["damage", "down"]);
  });
});

describe("en la pelea", () => {
  it("sin efectos, FightResult.effects está vacío", () => {
    expect(runFight(rolleandou, { seed: 3, combatants: [lyra, ogro] }).effects).toEqual({});
  });
});
