import { describe, expect, it } from "vitest";

import { parseAbilityCombat } from "./ability-schema";
import { EXAMPLE_ABILITIES } from "./examples";

const example = (i: number) => {
  const a = EXAMPLE_ABILITIES[i];
  if (!a) throw new Error("falta el ejemplo");
  return a.combat;
};
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe("parseAbilityCombat", () => {
  it.each(EXAMPLE_ABILITIES.map((a) => [a.name, a] as const))("acepta el ejemplo %s", (_n, a) => {
    expect(parseAbilityCombat(clone(a.combat))).toEqual(a.combat);
  });

  const shot = () =>
    clone(example(1)) as unknown as {
      onHit: {
        chance: number;
        pick?: string;
        options: { then: { options: Record<string, unknown>[] }[] }[];
      }[];
      [k: string]: unknown;
    };

  it("rechaza un then dentro de un then", () => {
    const raw = shot();
    const first = raw.onHit[0]?.options[0];
    if (first?.then[0]?.options[0]) first.then[0].options[0].then = clone(first.then);
    expect(parseAbilityCombat(raw)).toBeNull();
  });

  it("rechaza chance 0", () => {
    const raw = shot();
    if (raw.onHit[0]) raw.onHit[0].chance = 0;
    expect(parseAbilityCombat(raw)).toBeNull();
  });

  it("rechaza una fórmula inválida o con dados donde no van", () => {
    const raw = shot();
    raw.damageMult = "1d";
    expect(parseAbilityCombat(raw)).toBeNull();
    const buff = clone(example(0)) as unknown as { modifiers: { value: string }[] };
    if (buff.modifiers[0]) buff.modifiers[0].value = "1d6";
    expect(parseAbilityCombat(buff)).toBeNull();
  });

  it("rechaza una clave de más y valores que no son habilidades", () => {
    const raw = shot();
    raw.extra = 1;
    expect(parseAbilityCombat(raw)).toBeNull();
    expect(parseAbilityCombat(null)).toBeNull();
    expect(parseAbilityCombat({ type: "heal" })).toBeNull();
  });

  it("rechaza un JSON demasiado largo", () => {
    const mod = {
      stat: "v",
      op: "flat",
      value: `${"1+".repeat(95)}1`,
      appliesTo: "roll",
      turns: null,
    };
    const option = {
      label: "x",
      modifiers: Array.from({ length: 6 }, () => mod),
      damagePerTurn: null,
      then: [],
    };
    const raw = shot();
    raw.onHit = [{ chance: 50, pick: "random", options: Array.from({ length: 8 }, () => option) }];
    expect(JSON.stringify(raw).length).toBeGreaterThan(8000);
    expect(parseAbilityCombat(raw)).toBeNull();
    raw.onHit = [{ chance: 50, pick: "random", options: [option] }];
    expect(parseAbilityCombat(raw)).not.toBeNull();
  });

  it("rechaza más de 6 modificadores y critBonus fuera de rango", () => {
    const buff = clone(example(0)) as unknown as { modifiers: unknown[] };
    buff.modifiers = Array.from({ length: 7 }, () => buff.modifiers[0]);
    expect(parseAbilityCombat(buff)).toBeNull();
    const raw = shot();
    raw.critBonus = 101;
    expect(parseAbilityCombat(raw)).toBeNull();
  });
});
