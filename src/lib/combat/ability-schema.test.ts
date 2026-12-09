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

describe("parseAbilityCombat: límites", () => {
  type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const shot = () => clone(example(1)) as unknown as Loose;
  const buff = () => clone(example(0)) as unknown as Loose;
  const roll = (raw: Loose) => raw.onHit[0] as Loose;
  const option = (raw: Loose) => roll(raw).options[0] as Loose;
  const leaf = (raw: Loose) => option(raw).then[0].options[0] as Loose;

  it.each<[string, (raw: Loose) => void]>([
    ["más de 5 tiradas", (r) => (r.onHit = Array.from({ length: 6 }, () => roll(r)))],
    ["más de 8 opciones", (r) => (roll(r).options = Array.from({ length: 9 }, () => option(r)))],
    ["label vacío", (r) => (option(r).label = "")],
    ["label de más de 40", (r) => (option(r).label = "x".repeat(41))],
    ["chance 101", (r) => (roll(r).chance = 101)],
    ["chance 0", (r) => (roll(r).chance = 0)],
    ["chance no entero", (r) => (roll(r).chance = 50.5)],
    ["fórmula de más de 200", (r) => (r.damageMult = "1".repeat(201))],
    ["dados en damageMult", (r) => (r.damageMult = "1d6")],
    ["then con contenido en una hoja", (r) => (leaf(r).then = clone(option(r).then))],
    ["concentración 0", (r) => (r.concentration = { chance: 0 })],
    ["concentración 101", (r) => (r.concentration = { chance: 101 })],
  ])("rechaza %s", (_name, mutate) => {
    const raw = shot();
    mutate(raw);
    expect(parseAbilityCombat(raw)).toBeNull();
  });

  it("rechaza dados en el valor de un modificador y concentración fuera de rango en un buff", () => {
    const a = buff();
    a.modifiers[0].value = "2d4";
    expect(parseAbilityCombat(a)).toBeNull();
    const b = buff();
    b.concentration = { chance: 101 };
    expect(parseAbilityCombat(b)).toBeNull();
  });

  it("acepta dados en damagePerTurn", () => {
    const raw = shot();
    option(raw).damagePerTurn = "1d4+1";
    expect(parseAbilityCombat(raw)).not.toBeNull();
  });
});
